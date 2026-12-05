import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { repoRoot } from '../../config/vitest/vitest-lanes.mjs'
import { hashBytes, hashFile } from './baseline-support.mjs'
import { resolveTargetRunCount, runOptimizedBenchmark } from './benchmark-optimized.mjs'

const tempDirs = []
let savedExitCode

function makeTempDir() {
  const dir = mkdtempSync(path.join(tmpdir(), 'navslides-bench-opt-'))
  tempDirs.push(dir)
  return dir
}

const configHash = hashFile(path.join(repoRoot, 'vitest.config.mjs'))
const syntheticFiles = [
  { path: 'scripts/vitest/a.test.mjs', lane: 'node-parallel', sourceSha256: 'a'.repeat(64) },
  { path: 'scripts/vitest/b.test.mjs', lane: 'node-serial', sourceSha256: 'b'.repeat(64) },
]
const syntheticInventoryHash = hashBytes(
  JSON.stringify(
    syntheticFiles.map(({ path: file, sourceSha256 }) => ({ path: file, sourceSha256 }))
  )
)

function makeFacts({ dirty = false } = {}) {
  return {
    commit: '1'.repeat(40),
    dirtyStatus: dirty ? [' M scripts/vitest/benchmark-optimized.mjs'] : [],
    versions: { node: 'v22.0.0', npm: '10.0.0', vitest: '3.0.0', coverageV8: '3.0.0' },
    host: {
      platform: 'linux',
      arch: 'x64',
      logicalCpuCount: 4,
      totalMemoryBytes: 16 * 1024 ** 3,
      powerMode: 'ci',
    },
    browserInstallation: { root: '/tmp', entries: ['chromium-1'] },
  }
}

function makeBudget(status = 'measured') {
  if (status === 'pending') {
    return {
      schemaVersion: 1,
      kind: 'vitest-ci-wall-clock-budget',
      status: 'pending',
      requiredSampleCount: 5,
      sampleDurationsSeconds: [],
      maxWallSeconds: null,
      runnerClass: null,
      inventoryHash: null,
      configHash: null,
      measurementCommit: null,
      statistic: null,
      varianceMargin: null,
    }
  }
  return {
    schemaVersion: 1,
    kind: 'vitest-ci-wall-clock-budget',
    status: 'measured',
    requiredSampleCount: 5,
    maxWallSeconds: 1350,
    sampleDurationsSeconds: [990, 995, 1000, 1005, 1010],
    runnerClass: 'linux-x64-4cpu-16gb-ci',
    inventoryHash: syntheticInventoryHash,
    configHash,
    measurementCommit: '2'.repeat(40),
    statistic: 'measured-median-with-consolidated-1350-second-ceiling',
    varianceMargin: 0.25,
  }
}

function makeSample({ label, durationSeconds = 720, ok = true } = {}) {
  return {
    label,
    durationSeconds,
    exitCode: ok ? 0 : 1,
    signal: null,
    result: {
      readable: true,
      success: ok,
      counts: { failedTests: ok ? 0 : 1, pendingTests: 0 },
      executedFiles: syntheticFiles.map((entry) => entry.path),
      laneDurationsSeconds: {
        'node-parallel': durationSeconds / 2,
        'node-serial': durationSeconds / 2,
      },
    },
  }
}

function makeDeps({ dirty = false, env = { CI: 'true' }, sampleFactory = makeSample } = {}) {
  const runVitestSample = vi.fn(async ({ label }) => sampleFactory({ label }))
  return {
    env,
    captureFacts: () => makeFacts({ dirty }),
    discoverVitestFiles: () => syntheticFiles.map((entry) => entry.path),
    buildVitestTopology: () => ({ files: syntheticFiles }),
    runVitestSample,
  }
}

beforeEach(() => {
  savedExitCode = process.exitCode
  vi.spyOn(console, 'log').mockImplementation(() => {})
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

afterEach(() => {
  process.exitCode = savedExitCode
  vi.restoreAllMocks()
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

describe('resolveTargetRunCount', () => {
  const measured = { status: 'measured' }
  const validAuth = { valid: true, blockers: [] }

  it('defaults to 1 run when enforcing a measured CI budget', () => {
    expect(
      resolveTargetRunCount({
        mode: 'ci-budget',
        runCount: 5,
        configuredBudget: measured,
        budgetAuthority: validAuth,
        calibrate: false,
        enforceRunsEnv: undefined,
      })
    ).toEqual({ enforcingMeasured: true, targetRuns: 1, enforcementMode: 'measured-enforce' })
    expect(
      resolveTargetRunCount({
        mode: 'ci-budget',
        runCount: 5,
        configuredBudget: measured,
        budgetAuthority: validAuth,
        enforceRunsEnv: '',
      }).targetRuns
    ).toBe(1)
  })

  it('honors valid VITEST_CI_BUDGET_ENFORCE_RUNS overrides and rejects invalid values', () => {
    for (const [raw, expected] of [
      ['1', 1],
      ['2', 2],
      [' 3 ', 3],
      ['5', 5],
    ]) {
      expect(
        resolveTargetRunCount({
          mode: 'ci-budget',
          runCount: 5,
          configuredBudget: measured,
          budgetAuthority: validAuth,
          enforceRunsEnv: raw,
        })
      ).toEqual({
        enforcingMeasured: true,
        targetRuns: expected,
        enforcementMode: 'measured-enforce',
      })
    }
    for (const invalid of ['0', '-1', '6', '1.5', 'abc', '2abc', '   ', '1e1']) {
      expect(() =>
        resolveTargetRunCount({
          mode: 'ci-budget',
          runCount: 5,
          configuredBudget: measured,
          budgetAuthority: validAuth,
          enforceRunsEnv: invalid,
        })
      ).toThrow(/VITEST_CI_BUDGET_ENFORCE_RUNS/)
    }
  })

  it('preserves full sample counts for --calibrate, pending, non-authoritative, and optimized modes', () => {
    const cases = [
      {
        mode: 'ci-budget',
        runCount: 5,
        configuredBudget: measured,
        budgetAuthority: validAuth,
        calibrate: true,
        enforceRunsEnv: '1',
        expected: 5,
      },
      {
        mode: 'ci-budget',
        runCount: 5,
        configuredBudget: { status: 'pending' },
        budgetAuthority: validAuth,
        enforceRunsEnv: '1',
        expected: 5,
      },
      {
        mode: 'ci-budget',
        runCount: 5,
        configuredBudget: measured,
        budgetAuthority: { valid: false },
        enforceRunsEnv: '1',
        expected: 5,
      },
      {
        mode: 'optimized',
        runCount: 3,
        configuredBudget: null,
        budgetAuthority: validAuth,
        enforceRunsEnv: '1',
        expected: 3,
      },
    ]
    for (const { expected, ...input } of cases) {
      expect(resolveTargetRunCount(input)).toEqual({
        enforcingMeasured: false,
        targetRuns: expected,
        enforcementMode: 'full-sample',
      })
    }
  })
})

describe('runOptimizedBenchmark', () => {
  it('enforces a measured CI budget in 1 run without weakening gates or emitting a 1-sample candidate', async () => {
    const dir = makeTempDir()
    const budgetFile = path.join(dir, 'budget.json')
    writeFileSync(budgetFile, JSON.stringify(makeBudget('measured')))
    const deps = makeDeps({ env: { CI: 'true' } })

    const { receipt, exitCode } = await runOptimizedBenchmark(
      {
        mode: 'ci-budget',
        runs: '5',
        budget: budgetFile,
        out: path.join(dir, 'out.json'),
        rawDir: path.join(dir, 'raw'),
      },
      deps
    )

    expect(exitCode).toBe(0)
    expect(deps.runVitestSample).toHaveBeenCalledTimes(1)
    expect(receipt.valid).toBe(true)
    expect(receipt.protocol).toEqual({
      requestedRuns: 5,
      targetRuns: 1,
      completedRuns: 1,
      enforcementMode: 'measured-enforce',
      serialSamples: true,
    })
    expect(receipt.budget.valid).toBe(true)
    expect(receipt.budget.enforced).toBe(true)
    expect(receipt.budget.preview).toBeNull()
    expect(receipt.budget.candidate).toBeNull()
  })

  it('supports VITEST_CI_BUDGET_ENFORCE_RUNS override and still fails when budget ceiling is exceeded', async () => {
    const dir = makeTempDir()
    const budgetFile = path.join(dir, 'budget.json')
    writeFileSync(budgetFile, JSON.stringify(makeBudget('measured')))

    const overrideDeps = makeDeps({ env: { CI: 'true', VITEST_CI_BUDGET_ENFORCE_RUNS: '2' } })
    const ok = await runOptimizedBenchmark(
      {
        mode: 'ci-budget',
        runs: '5',
        budget: budgetFile,
        out: path.join(dir, 'ok.json'),
        rawDir: path.join(dir, 'raw-ok'),
      },
      overrideDeps
    )
    expect(overrideDeps.runVitestSample).toHaveBeenCalledTimes(2)
    expect(ok.receipt.valid).toBe(true)
    expect(ok.receipt.protocol.targetRuns).toBe(2)
    expect(ok.receipt.budget.candidate).toBeNull()

    const slowDeps = makeDeps({
      env: { CI: 'true' },
      sampleFactory: ({ label }) => makeSample({ label, durationSeconds: 1400 }),
    })
    const slow = await runOptimizedBenchmark(
      {
        mode: 'ci-budget',
        runs: '5',
        budget: budgetFile,
        out: path.join(dir, 'slow.json'),
        rawDir: path.join(dir, 'raw-slow'),
      },
      slowDeps
    )
    expect(slow.exitCode).toBe(2)
    expect(slow.receipt.valid).toBe(false)
    expect(slow.receipt.budget.valid).toBe(false)

    const missingFileDeps = makeDeps({
      env: { CI: 'true' },
      sampleFactory: ({ label }) => {
        const sample = makeSample({ label })
        sample.result.executedFiles = [syntheticFiles[0].path]
        return sample
      },
    })
    const incomplete = await runOptimizedBenchmark(
      {
        mode: 'ci-budget',
        runs: '5',
        budget: budgetFile,
        out: path.join(dir, 'inc.json'),
        rawDir: path.join(dir, 'raw-inc'),
      },
      missingFileDeps
    )
    expect(incomplete.exitCode).toBe(2)
    expect(incomplete.receipt.executionInventory.valid).toBe(false)
    expect(incomplete.receipt.valid).toBe(false)
  })

  it('runs all 5 samples for --calibrate, pending budgets, and local preview calibration', async () => {
    const dir = makeTempDir()
    const measuredFile = path.join(dir, 'measured.json')
    const pendingFile = path.join(dir, 'pending.json')
    writeFileSync(measuredFile, JSON.stringify(makeBudget('measured')))
    writeFileSync(pendingFile, JSON.stringify(makeBudget('pending')))

    const calDeps = makeDeps({ env: { CI: 'true' } })
    const cal = await runOptimizedBenchmark(
      {
        mode: 'ci-budget',
        runs: '5',
        budget: measuredFile,
        calibrate: true,
        out: path.join(dir, 'cal.json'),
        rawDir: path.join(dir, 'raw-cal'),
      },
      calDeps
    )
    expect(calDeps.runVitestSample).toHaveBeenCalledTimes(5)
    expect(cal.receipt.valid).toBe(true)
    expect(cal.receipt.protocol).toMatchObject({
      requestedRuns: 5,
      targetRuns: 5,
      completedRuns: 5,
      enforcementMode: 'full-sample',
    })
    expect(cal.receipt.budget.candidate).not.toBeNull()

    const pendDeps = makeDeps({ env: { CI: 'true' } })
    const pend = await runOptimizedBenchmark(
      {
        mode: 'ci-budget',
        runs: '5',
        budget: pendingFile,
        out: path.join(dir, 'pend.json'),
        rawDir: path.join(dir, 'raw-pend'),
      },
      pendDeps
    )
    expect(pendDeps.runVitestSample).toHaveBeenCalledTimes(5)
    expect(pend.receipt.valid).toBe(false)
    expect(pend.receipt.budget.candidate).not.toBeNull()

    const localDeps = makeDeps({ env: {} })
    const local = await runOptimizedBenchmark(
      {
        mode: 'ci-budget',
        runs: '5',
        budget: measuredFile,
        out: path.join(dir, 'local.json'),
        rawDir: path.join(dir, 'raw-local'),
      },
      localDeps
    )
    expect(localDeps.runVitestSample).toHaveBeenCalledTimes(5)
    expect(local.receipt.valid).toBe(false)
    expect(local.receipt.budget.preview).not.toBeNull()
    expect(local.receipt.budget.candidate).toBeNull()
  })

  it('preserves 3-sample protocol for optimized mode', async () => {
    const dir = makeTempDir()
    const inventoryFile = path.join(dir, 'frozen.json')
    const baselineFile = path.join(dir, 'baseline.json')
    const facts = makeFacts()
    writeFileSync(
      inventoryFile,
      JSON.stringify({
        inventory: {
          fileCount: syntheticFiles.length,
          hash: syntheticInventoryHash,
          files: syntheticFiles.map(({ path: file, sourceSha256 }) => ({
            path: file,
            sourceSha256,
          })),
        },
      })
    )
    writeFileSync(
      baselineFile,
      JSON.stringify({
        valid: true,
        medianSeconds: 1200,
        subject: { inventoryHash: syntheticInventoryHash },
        facts,
        runs: [],
      })
    )
    const deps = makeDeps({ env: { CI: 'true' } })

    const { receipt, exitCode } = await runOptimizedBenchmark(
      {
        mode: 'optimized',
        runs: '3',
        inventory: inventoryFile,
        baseline: baselineFile,
        out: path.join(dir, 'opt.json'),
        rawDir: path.join(dir, 'raw-opt'),
      },
      deps
    )
    expect(exitCode).toBe(0)
    expect(deps.runVitestSample).toHaveBeenCalledTimes(3)
    expect(receipt.valid).toBe(true)
    expect(receipt.protocol).toEqual({
      requestedRuns: 3,
      targetRuns: 3,
      completedRuns: 3,
      enforcementMode: 'full-sample',
      serialSamples: true,
    })
  })
})

describe('benchmark-full-suite CLI dirty CI preflight smoke test', () => {
  it.each([
    ['default ci-budget flags', []],
    ['explicit --calibrate flag', ['--calibrate']],
  ])('exits 2 fast and writes preflight-blocked.json with %s', (_label, extraFlags) => {
    const dir = makeTempDir()
    const outPath = path.join(dir, 'receipt.json')
    const rawDir = path.join(dir, 'raw')
    const fakeIndex = path.join(dir, 'nonexistent-git-index')
    const started = Date.now()
    const result = spawnSync(
      process.execPath,
      [
        path.join(repoRoot, 'scripts', 'vitest', 'benchmark-full-suite.mjs'),
        '--mode',
        'ci-budget',
        '--runs',
        '5',
        '--budget',
        'config/vitest/performance-budget.json',
        ...extraFlags,
        '--out',
        outPath,
        '--raw-dir',
        rawDir,
      ],
      {
        cwd: repoRoot,
        encoding: 'utf8',
        env: { ...process.env, CI: 'true', GIT_INDEX_FILE: fakeIndex },
      }
    )

    expect(result.status).toBe(2)
    expect(Date.now() - started).toBeLessThan(15000)
    const preflightPath = path.join(rawDir, 'preflight-blocked.json')
    expect(existsSync(preflightPath)).toBe(true)
    expect(JSON.parse(readFileSync(preflightPath, 'utf8'))).toEqual({
      blockers: [{ sample: 'preflight', reason: 'dirty-subject' }],
    })
    const receipt = JSON.parse(readFileSync(outPath, 'utf8'))
    expect(receipt.valid).toBe(false)
    expect(receipt.runs).toEqual([])
    expect(receipt.protocol).toEqual({
      requestedRuns: 5,
      targetRuns: 5,
      completedRuns: 0,
      enforcementMode: 'full-sample',
      serialSamples: true,
    })
  })
})
