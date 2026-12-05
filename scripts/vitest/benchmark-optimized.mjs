import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import {
  FROZEN_INVENTORY_PATH,
  buildVitestTopology,
  discoverVitestFiles,
  repoRoot,
} from '../../config/vitest/vitest-lanes.mjs'
import {
  evaluatePerformanceBudget,
  validatePerformanceBudgetSchema,
} from './performance-budget.mjs'
import { captureFacts, hashBytes, hashFile } from './baseline-support.mjs'
import {
  assertFrozenInventory,
  buildOptimizedComparison,
  deriveMeasuredBudget,
  evaluateBudgetAuthority,
  summarizeBenchmarkRuns,
  validateBenchmarkExecution,
} from './benchmark-support.mjs'
import { runVitestSample } from './benchmark-runner.mjs'

function runnerClass(facts, env = process.env) {
  if (env.VITEST_RUNNER_CLASS) return env.VITEST_RUNNER_CLASS
  // Linux MemTotal excludes hypervisor/kernel-reserved pages (~380-700 MiB on 16 GiB CI VMs),
  // so AWS (15.33 GiB) and Azure (15.62 GiB) ubuntu-latest runners both map to nominal 16gb.
  const memoryGb = Math.ceil(facts.host.totalMemoryBytes / 1024 ** 3)
  return [
    facts.host.platform,
    facts.host.arch,
    `${facts.host.logicalCpuCount}cpu`,
    `${memoryGb}gb`,
    env.CI ? 'ci' : 'local',
  ].join('-')
}

function currentInventory(topology) {
  const files = topology.files.map(({ path: file, sourceSha256 }) => ({
    path: file,
    sourceSha256,
  }))
  return {
    algorithm: 'sha256',
    hash: hashBytes(JSON.stringify(files)),
    fileCount: files.length,
    files,
  }
}

function defaultOutput(mode) {
  return path.join(repoRoot, '.tmp', `vitest-${mode}-benchmark.json`)
}

export function resolveTargetRunCount({
  mode,
  runCount,
  configuredBudget = null,
  budgetAuthority = { valid: false },
  calibrate = false,
  enforceRunsEnv = process.env.VITEST_CI_BUDGET_ENFORCE_RUNS,
}) {
  const enforcingMeasured =
    mode === 'ci-budget' &&
    configuredBudget?.status === 'measured' &&
    budgetAuthority?.valid === true &&
    !calibrate
  if (!enforcingMeasured) {
    return {
      enforcingMeasured: false,
      targetRuns: runCount,
      enforcementMode: 'full-sample',
    }
  }
  if (enforceRunsEnv == null || enforceRunsEnv === '') {
    return {
      enforcingMeasured: true,
      targetRuns: 1,
      enforcementMode: 'measured-enforce',
    }
  }
  const trimmed = String(enforceRunsEnv).trim()
  const parsed = /^\d+$/.test(trimmed) ? Number(trimmed) : Number.NaN
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > runCount) {
    throw new Error(`VITEST_CI_BUDGET_ENFORCE_RUNS must be an integer between 1 and ${runCount}`)
  }
  return {
    enforcingMeasured: true,
    targetRuns: parsed,
    enforcementMode: 'measured-enforce',
  }
}

export function writeBenchmarkReceipt(outputPath, receipt) {
  mkdirSync(path.dirname(outputPath), { recursive: true })
  writeFileSync(outputPath, `${JSON.stringify(receipt, null, 2)}\n`)
  return receipt.valid ? 0 : 2
}

export async function runOptimizedBenchmark(values, deps = {}) {
  const env = deps.env || process.env
  const readFacts = deps.captureFacts || captureFacts
  const discoverFiles = deps.discoverVitestFiles || discoverVitestFiles
  const buildTopology = deps.buildVitestTopology || buildVitestTopology
  const runSample = deps.runVitestSample || runVitestSample

  const mode = values.mode
  const runCount = Number(values.runs || (mode === 'ci-budget' ? 5 : 3))
  const minimum = mode === 'ci-budget' ? 5 : 3
  if (!Number.isInteger(runCount) || runCount < minimum) {
    throw new Error(`--runs must be at least ${minimum} for ${mode}`)
  }
  const facts = readFacts()
  const configPath = path.join(repoRoot, 'vitest.config.mjs')
  const configHash = hashFile(configPath)
  const topology = buildTopology({ files: discoverFiles() })
  let inventory = currentInventory(topology)
  let extraArgs = []
  let frozenInventoryPath = null
  let frozenInventoryHash = null
  if (mode === 'optimized') {
    frozenInventoryPath = path.resolve(repoRoot, values.inventory || FROZEN_INVENTORY_PATH)
    const frozenReceipt = JSON.parse(readFileSync(frozenInventoryPath, 'utf8'))
    frozenInventoryHash = frozenReceipt.inventory.hash
    const frozenPaths = frozenReceipt.inventory.files.map((entry) => entry.path)
    const frozenTopology = buildTopology({ files: frozenPaths })
    inventory = currentInventory(frozenTopology)
    assertFrozenInventory(frozenReceipt, inventory)
    const frozenSet = new Set(frozenPaths)
    extraArgs = topology.files
      .filter((entry) => !frozenSet.has(entry.path))
      .flatMap((entry) => ['--exclude', entry.path])
  }
  const laneByPath = new Map(topology.files.map((entry) => [entry.path, entry.lane]))
  const rawRoot = values['raw-dir']
    ? path.resolve(repoRoot, values['raw-dir'])
    : values.rawDir
      ? path.resolve(repoRoot, values.rawDir)
      : path.join(repoRoot, '.tmp', `vitest-${mode}-raw`)
  mkdirSync(rawRoot, { recursive: true })
  const subject = {
    commit: facts.commit,
    dirty: facts.dirtyStatus.length > 0,
    configPath: 'vitest.config.mjs',
    configHash,
    inventoryHash: frozenInventoryHash || inventory.hash,
    currentSourceInventoryHash: inventory.hash,
    sourceHashMatchesFrozen:
      frozenInventoryHash == null ? null : frozenInventoryHash === inventory.hash,
    inventoryFileCount: inventory.fileCount,
    frozenInventoryPath: frozenInventoryPath
      ? path.relative(repoRoot, frozenInventoryPath).replaceAll('\\', '/')
      : null,
    runnerClass: runnerClass(facts, env),
    versions: facts.versions,
    host: facts.host,
    browserInstallation: facts.browserInstallation,
  }
  const ciEquivalent = env.CI === 'true' || env.VITEST_CI_EQUIVALENT === '1'
  const budgetAuthority = evaluateBudgetAuthority({
    dirty: subject.dirty,
    ciEquivalent,
  })
  let configuredBudget = null
  let preflightBlockers = []
  let preflightEnforced = false
  if (mode === 'ci-budget') {
    if (!values.budget) throw new Error('ci-budget mode requires --budget')
    const budgetPath = path.resolve(repoRoot, values.budget)
    configuredBudget = validatePerformanceBudgetSchema(JSON.parse(readFileSync(budgetPath, 'utf8')))
    if (ciEquivalent && !budgetAuthority.valid) {
      preflightBlockers = budgetAuthority.blockers.map((reason) => ({
        sample: 'preflight',
        reason,
      }))
      preflightEnforced = false
    } else if (configuredBudget.status === 'measured' && budgetAuthority.valid) {
      const precheck = evaluatePerformanceBudget(
        configuredBudget,
        [
          {
            label: 'preflight',
            wallSeconds: configuredBudget.maxWallSeconds,
            runnerClass: subject.runnerClass,
            inventoryHash: subject.inventoryHash,
            configHash: subject.configHash,
          },
        ],
        { authorityValid: true }
      )
      preflightBlockers = precheck.blockers
      preflightEnforced = precheck.enforced
    }
  }
  const { targetRuns, enforcementMode } = resolveTargetRunCount({
    mode,
    runCount,
    configuredBudget,
    budgetAuthority,
    calibrate: Boolean(values.calibrate),
    enforceRunsEnv: env.VITEST_CI_BUDGET_ENFORCE_RUNS,
  })
  const runs = []
  if (preflightBlockers.length > 0) {
    // Keep a marker inside rawRoot so CI artifact upload (`if-no-files-found: error`) always succeeds.
    writeFileSync(
      path.join(rawRoot, 'preflight-blocked.json'),
      `${JSON.stringify({ blockers: preflightBlockers }, null, 2)}\n`
    )
  } else {
    for (let index = 1; index <= targetRuns; index += 1) {
      const sample = await runSample({
        label: `${mode}-run-${index}`,
        rawRoot,
        extraArgs,
        laneByPath,
      })
      runs.push(sample)
      if (mode === 'ci-budget') {
        const sampleGreen =
          sample.exitCode === 0 &&
          sample.result?.readable === true &&
          sample.result?.success === true &&
          sample.result?.counts?.failedTests === 0
        const exceedsBudget =
          budgetAuthority.valid &&
          configuredBudget?.status === 'measured' &&
          Number.isFinite(sample.durationSeconds) &&
          sample.durationSeconds > configuredBudget.maxWallSeconds
        if (!sampleGreen || exceedsBudget) break
      }
    }
  }
  const summary =
    runs.length > 0
      ? summarizeBenchmarkRuns(runs)
      : {
          green: false,
          medianSeconds: 0,
          minSeconds: 0,
          maxSeconds: 0,
          meanSeconds: 0,
          maxFailedTests: 0,
          maxPendingTests: 0,
        }
  const executionInventory =
    runs.length > 0
      ? validateBenchmarkExecution(
          runs,
          inventory.files.map((entry) => entry.path)
        )
      : { valid: false, runs: [] }
  let comparison = null
  if (mode === 'optimized') {
    const baselinePath = path.resolve(
      repoRoot,
      values.baseline ||
        'plans/260925-0631-single-user-powerpoint-native-fidelity-release-deep-tdd/reports/vitest-baseline-attempt-2.json'
    )
    const baseline = JSON.parse(readFileSync(baselinePath, 'utf8'))
    comparison = {
      baselinePath: path.relative(repoRoot, baselinePath).replaceAll('\\', '/'),
      ...buildOptimizedComparison(baseline, {
        medianSeconds: summary.medianSeconds,
        inventoryHash: subject.inventoryHash,
        sourceHashMatchesFrozen: subject.sourceHashMatchesFrozen,
        pendingTests: summary.maxPendingTests,
        facts,
      }),
    }
  }
  let budget = null
  if (mode === 'ci-budget') {
    const durations = runs.map((run) => run.durationSeconds)
    const preview =
      runs.length >= configuredBudget.requiredSampleCount &&
      summary.green &&
      executionInventory.valid
        ? deriveMeasuredBudget({
            durations,
            requiredSampleCount: configuredBudget.requiredSampleCount,
            runnerClass: subject.runnerClass,
            inventoryHash: subject.inventoryHash,
            configHash: subject.configHash,
            measurementCommit: subject.commit,
          })
        : null
    const enforcement =
      preflightBlockers.length > 0
        ? { valid: false, enforced: preflightEnforced, blockers: preflightBlockers }
        : evaluatePerformanceBudget(
            configuredBudget,
            runs.map((run) => ({
              label: run.label,
              wallSeconds: run.durationSeconds,
              runnerClass: subject.runnerClass,
              inventoryHash: subject.inventoryHash,
              configHash: subject.configHash,
            })),
            { authorityValid: budgetAuthority.valid }
          )
    budget = {
      configured: configuredBudget,
      authority: budgetAuthority,
      candidate: budgetAuthority.valid ? preview : null,
      preview,
      ...enforcement,
    }
  }
  const receipt = {
    schemaVersion: 1,
    kind: `vitest-${mode}-benchmark`,
    capturedAt: new Date().toISOString(),
    subject,
    protocol: {
      requestedRuns: runCount,
      targetRuns,
      completedRuns: runs.length,
      enforcementMode,
      serialSamples: true,
    },
    runs,
    ...summary,
    executionInventory,
    comparison,
    budget,
    valid:
      runs.length === targetRuns &&
      summary.green &&
      executionInventory.valid &&
      (comparison?.protocolCompatible ?? true) &&
      (mode !== 'ci-budget' || (budgetAuthority.valid && budget.valid)),
  }
  const outputPath = path.resolve(repoRoot, values.out || defaultOutput(mode))
  const receiptExitCode = writeBenchmarkReceipt(outputPath, receipt)
  console.log(`[vitest-benchmark] ${mode} median ${summary.medianSeconds} seconds`)
  console.log(`[vitest-benchmark] receipt ${path.relative(repoRoot, outputPath)}`)
  if (mode === 'ci-budget') {
    for (const blocker of budget.blockers) {
      const sample = blocker.sample == null ? '' : `${blocker.sample}: `
      console.error(`[vitest-benchmark] budget gate blocked: ${sample}${blocker.reason}`)
    }
  }
  if (!receipt.valid) {
    for (const run of runs) {
      const result = run.result
      if (
        run.exitCode === 0 &&
        result?.readable &&
        result?.success &&
        result?.counts?.failedTests === 0
      )
        continue
      console.error(
        `[vitest-benchmark] ${run.label}: exit=${run.exitCode}, signal=${run.signal}, ` +
          `readable=${result?.readable ?? false}, success=${result?.success ?? false}, ` +
          `failedTests=${result?.counts?.failedTests ?? 'unknown'}, ` +
          `error=${run.error || result?.error || 'none'}; ` +
          `logs: ${run.raw?.stderr ?? 'unavailable'}, ${run.raw?.stdout ?? 'unavailable'}`
      )
      for (const failure of result?.failedAssertions || []) {
        console.error(`[vitest-benchmark] ${run.label} failed: ${failure}`)
      }
    }
    for (const [index, validation] of executionInventory.runs.entries()) {
      for (const [reason, files] of Object.entries(validation)) {
        if (files.length)
          console.error(`[vitest-benchmark] run ${index + 1} ${reason}: ${files.join(', ')}`)
      }
    }
    if (comparison && !comparison.protocolCompatible) {
      console.error(
        `[vitest-benchmark] incompatible baseline protocol: ${JSON.stringify(comparison)}`
      )
    }
    if (mode === 'ci-budget' && !budgetAuthority.valid) {
      console.error(
        `[vitest-benchmark] budget authority blockers: ${budgetAuthority.blockers.join(', ')}`
      )
      if (subject.dirty)
        console.error(`[vitest-benchmark] dirty files: ${facts.dirtyStatus.join(', ')}`)
    }
    process.exitCode = receiptExitCode
  }
  return { receipt, exitCode: receiptExitCode }
}
