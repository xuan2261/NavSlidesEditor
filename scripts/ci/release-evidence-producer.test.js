import { afterEach, describe, expect, it } from 'vitest'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { resolve, join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'
import {
  stageSyntheticLinuxCli,
  stageSyntheticWindowsCli,
  syntheticGhResult,
  syntheticWindowsLeaf,
} from './release-evidence-test-support.mjs'
import { createHostReceipt, hashReceipt } from './release-receipts.mjs'
import { sha256 } from './release-receipt-canonical.mjs'
import { createSubject } from '../feature-inventory/education-qualification-stage.mjs'

const cli = resolve('scripts/ci/release-receipt-workflow.mjs')
const realPolicy = JSON.parse(readFileSync(resolve('config/release-target-policy.json'), 'utf8'))
const subject = 'a'.repeat(40)
const client = 'c'.repeat(64)
const roots = []
function sandbox() {
  const root = mkdtempSync(join(tmpdir(), 'navslides-release-producer-test-'))
  roots.push(root)
  mkdirSync(join(root, 'electron'))
  writeFileSync(join(root, 'package-lock.json'), '{}')
  writeFileSync(join(root, 'electron/server-package-lock.json'), '{}')
  return root
}
function put(root, path, value) {
  mkdirSync(resolve(root, path, '..'), { recursive: true })
  writeFileSync(join(root, path), typeof value === 'string' ? value : JSON.stringify(value))
}
function runWithEnv(root, envOverrides, ...args) {
  const loaderPath = join(root, 'register-physical-test-double.mjs')
  const nodeArgs =
    (args[0] === 'windows' || args[0] === 'physical-preflight') && existsSync(loaderPath)
      ? ['--import', pathToFileURL(loaderPath).href]
      : []
  const env = {
    ...process.env,
    GITHUB_REPOSITORY: 'example/repo',
    GITHUB_RUN_ID: '101',
    GITHUB_RUN_ATTEMPT: '1',
    WINDOWS_SIGNING_SUBJECT: 'CN=Synthetic unit signer',
    WINDOWS_SIGNING_THUMBPRINT: 'A'.repeat(40),
    GITHUB_REF: args[0] === 'linux' ? 'refs/heads/master' : 'refs/tags/v1.17.0',
    ...envOverrides,
  }
  for (const [key, value] of Object.entries(env)) {
    if (value === undefined) delete env[key]
  }
  return spawnSync(process.execPath, [...nodeArgs, cli, ...args], {
    cwd: root,
    encoding: 'utf8',
    env,
  })
}
function run(root, ...args) {
  return runWithEnv(root, {}, ...args)
}
afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true })
})

describe('release producer boundary (synthetic negative inputs, not qualification evidence)', () => {
  it('rejects declaration-only Linux gates even when legacy evidence files exist', () => {
    const root = sandbox()
    const fixture = stageSyntheticLinuxCli(root)
    fixture.put('evidence/supply-chain/container-supply-chain-receipt.json', { status: 'passed' })
    const result = run(
      root,
      'linux',
      subject,
      fixture.clientDigest,
      'release-target-policy-v5',
      'evidence'
    )
    expect(result.error).toBeUndefined()
    expect(result.status).not.toBe(0)
    expect(existsSync(join(root, 'linux-ci-receipt.json'))).toBe(false)
  })

  it('rejects Linux qualification without an evidence root', () => {
    const root = sandbox()
    const result = run(root, 'linux', subject, client, 'release-target-policy-v5')
    expect(result.error).toBeUndefined()
    expect(result.status).not.toBe(0)
    expect(existsSync(join(root, 'linux-ci-receipt.json'))).toBe(false)
  })

  it('does not normalize empty gh verification results into verified attestations', () => {
    const root = sandbox()
    put(root, 'verification.json', [])
    put(root, 'post-download/NavSlides Editor Setup 1.17.0.exe', 'synthetic installer bytes')
    put(root, 'post-download/NavSlides Editor 1.17.0.exe', 'synthetic portable bytes')
    mkdirSync(join(root, 'evidence'))
    const result = run(
      root,
      'attestation-windows',
      'verification.json',
      subject,
      client,
      'https://github.com/example/repo/.github/workflows/reusable-windows-qualification.yml@refs/tags/v1.17.0'
    )
    expect(result.error).toBeUndefined()
    expect(result.status).not.toBe(0)
    expect(existsSync(join(root, 'evidence/attestation-policy.json'))).toBe(false)
  })
  it('Audit regression: Linux accepts the runtime producer string subject through the actual CLI', () => {
    const root = sandbox()
    const fixture = stageSyntheticLinuxCli(root)
    const manifest = JSON.parse(
      readFileSync(join(root, 'evidence/client/client-dist-manifest.json'), 'utf8')
    )
    expect(manifest.build.inputHash).toBe(createSubject(root).subjectHash)
    const result = run(
      root,
      'linux',
      subject,
      fixture.clientDigest,
      'release-target-policy-v5',
      'evidence'
    )
    expect(result.error).toBeUndefined()
    expect(result.status).toBe(0)
    const receipt = JSON.parse(readFileSync(join(root, 'linux-ci-receipt.json'), 'utf8'))
    expect(receipt.status).toBe('passed')
    expect(receipt.host).toBe('linux-ci')
    expect(receipt.subjectSha).toBe(subject)
    expect(receipt.clientDigest).toBe(fixture.clientDigest)
    expect(receipt.evidence.files.client['client-dist-manifest.json']).toBe(fixture.clientDigest)
    expect(receipt.evidence.jobs).toHaveLength(16)
  })
  it.each([
    ['mismatched string', 'b'.repeat(40)],
    ['missing subject', undefined],
    ['null subject', null],
    ['empty string', ''],
    ['short SHA', 'a'.repeat(39)],
    ['legacy object shape', { sha: subject }],
  ])('Audit regression: Linux rejects runtime %s without issuing a receipt', (_, clientSubject) => {
    const root = sandbox()
    const fixture = stageSyntheticLinuxCli(root)
    fixture.put('evidence/docker/docker-runtime-closure.json', { clientDist: true, clientSubject })
    const result = run(
      root,
      'linux',
      subject,
      fixture.clientDigest,
      'release-target-policy-v5',
      'evidence'
    )
    expect(result.error).toBeUndefined()
    expect(result.status).toBe(1)
    expect(existsSync(join(root, 'linux-ci-receipt.json'))).toBe(false)
  })
  it('Windows CLI qualifies cleanly under release-target-policy-v5 without physical envelopes (signed and unsigned)', () => {
    const signedRoot = sandbox()
    const signedFixture = stageSyntheticWindowsCli(signedRoot, {
      policy: realPolicy,
      includePhysical: false,
      unsigned: false,
    })
    const preflight = run(
      signedRoot,
      'physical-preflight',
      subject,
      signedFixture.clientDigest,
      'release-target-policy-v5',
      '101',
      '',
      '',
      '',
      ''
    )
    expect(preflight.error).toBeUndefined()
    expect(preflight.status).toBe(0)
    const admission = JSON.parse(
      readFileSync(join(signedRoot, 'evidence/physical-release-admission.json'), 'utf8')
    )
    expect(admission.officecli).toEqual({ status: 'not-selected' })
    expect(admission.fidelity).toEqual({ status: 'not-selected' })

    const signedResult = run(
      signedRoot,
      'windows',
      subject,
      signedFixture.clientDigest,
      'release-target-policy-v5',
      '101',
      '',
      '',
      '',
      ''
    )
    expect(signedResult.error).toBeUndefined()
    expect(signedResult.status).toBe(0)
    const signedReceipt = JSON.parse(
      readFileSync(join(signedRoot, 'windows-qualification-receipt.json'), 'utf8')
    )
    expect(signedReceipt.status).toBe('passed')
    expect(signedReceipt.evidence.office).toBeUndefined()
    expect(signedReceipt.evidence.fidelity).toBeUndefined()
    expect(signedReceipt.gates['officecli-physical']).toBeUndefined()
    expect(signedReceipt.gates['fidelity-powerpoint']).toBeUndefined()
    expect(signedReceipt.evidence.physicalQualification).toEqual({
      officecliPhysical: 'not-selected',
      powerpointFidelity: 'not-selected',
      officecliClaim: false,
      powerpointFidelityClaim: false,
    })

    const unsignedRoot = sandbox()
    const unsignedFixture = stageSyntheticWindowsCli(unsignedRoot, {
      policy: realPolicy,
      includePhysical: false,
      unsigned: true,
    })
    const unsignedResult = runWithEnv(
      unsignedRoot,
      {
        WINDOWS_SIGNING_SCRIPT: undefined,
        WINDOWS_SIGNING_SUBJECT: undefined,
        WINDOWS_SIGNING_THUMBPRINT: undefined,
        RFC3161_TIMESTAMP_URL: undefined,
      },
      'windows',
      subject,
      unsignedFixture.clientDigest,
      'release-target-policy-v5',
      '101',
      '',
      '',
      '',
      ''
    )
    expect(unsignedResult.error).toBeUndefined()
    expect(unsignedResult.status).toBe(0)
    const unsignedReceipt = JSON.parse(
      readFileSync(join(unsignedRoot, 'windows-qualification-receipt.json'), 'utf8')
    )
    expect(unsignedReceipt.status).toBe('passed')
    expect(unsignedReceipt.evidence.signingMode).toBe('authenticode-unsigned')
    expect(unsignedReceipt.gates['authenticode-unsigned']).toMatch(/^[a-f0-9]{64}$/)
    expect(unsignedReceipt.evidence.physicalQualification).toEqual({
      officecliPhysical: 'not-selected',
      powerpointFidelity: 'not-selected',
      officecliClaim: false,
      powerpointFidelityClaim: false,
    })

    const badPolicyRoot = sandbox()
    const badPolicy = structuredClone(realPolicy)
    badPolicy.physicalQualification.officecliClaim = true
    const badFixture = stageSyntheticWindowsCli(badPolicyRoot, {
      policy: badPolicy,
      includePhysical: false,
      unsigned: false,
    })
    const denied = run(
      badPolicyRoot,
      'windows',
      subject,
      badFixture.clientDigest,
      'release-target-policy-v5',
      '101'
    )
    expect(denied.status).toBe(1)
    expect(existsSync(join(badPolicyRoot, 'windows-qualification-receipt.json'))).toBe(false)
  })
  it('Audit regression: opt-in physical policy accepts valid physical envelopes and fails closed when omitted or colliding', () => {
    const optInPolicy = structuredClone(realPolicy)
    optInPolicy.targets.windows.requiredGates = [
      'electron-runtime-closure',
      'officecli-physical',
      'fidelity-powerpoint',
      'attestation',
    ]
    const root = sandbox()
    const fixture = stageSyntheticWindowsCli(root, { policy: optInPolicy, includePhysical: true })
    const result = run(
      root,
      'windows',
      subject,
      fixture.clientDigest,
      'release-target-policy-v5',
      '101',
      '202',
      '303',
      'officecli-synthetic-test-double',
      'fidelity-synthetic-test-double'
    )
    expect(result.error).toBeUndefined()
    expect(result.status).toBe(0)
    const receipt = JSON.parse(
      readFileSync(join(root, 'windows-qualification-receipt.json'), 'utf8')
    )
    const runtimeHash = sha256(readFileSync(join(root, 'evidence/runtime-closure.json')))
    expect(receipt.status).toBe('passed')
    expect(receipt.host).toBe('windows')
    expect(receipt.subjectSha).toBe(subject)
    expect(receipt.clientDigest).toBe(fixture.clientDigest)
    expect(receipt.parentReceiptHash).toBe(hashReceipt(fixture.linuxReceipt))
    expect(receipt.evidence.runtimeHash).toBe(runtimeHash)
    expect(receipt.gates['electron-runtime-closure']).toBe(runtimeHash)
    expect(Object.keys(receipt.artifacts).sort()).toEqual(['nsis-exe', 'portable-exe'])
    expect(receipt.evidence.office.limitations).toContain('unit-test-double')
    expect(receipt.evidence.fidelity.limitations).toContain('unit-test-double')

    const missingRunRoot = sandbox()
    const missingFixture = stageSyntheticWindowsCli(missingRunRoot, {
      policy: optInPolicy,
      includePhysical: true,
    })
    const missingRun = run(
      missingRunRoot,
      'windows',
      subject,
      missingFixture.clientDigest,
      'release-target-policy-v5',
      '101',
      '',
      '303',
      '',
      'fidelity-synthetic-test-double'
    )
    expect(missingRun.status).toBe(1)
    expect(existsSync(join(missingRunRoot, 'windows-qualification-receipt.json'))).toBe(false)

    const duplicateRun = run(
      missingRunRoot,
      'windows',
      subject,
      missingFixture.clientDigest,
      'release-target-policy-v5',
      '101',
      '101',
      '303',
      'officecli-synthetic-test-double',
      'fidelity-synthetic-test-double'
    )
    expect(duplicateRun.status).toBe(1)
    expect(existsSync(join(missingRunRoot, 'windows-qualification-receipt.json'))).toBe(false)
  })
  it.each([
    ['mismatched string', 'b'.repeat(40)],
    ['legacy object shape', { sha: subject }],
  ])(
    'Audit regression: Windows rejects runtime %s without issuing a receipt',
    (_, clientSubject) => {
      const root = sandbox()
      const fixture = stageSyntheticWindowsCli(root, {
        policy: realPolicy,
        includePhysical: false,
      })
      fixture.put('evidence/runtime-closure.json', { clientDist: true, clientSubject })
      const result = run(
        root,
        'windows',
        subject,
        fixture.clientDigest,
        'release-target-policy-v5',
        '101',
        '',
        '',
        '',
        ''
      )
      expect(result.error).toBeUndefined()
      expect(result.status).toBe(1)
      expect(existsSync(join(root, 'windows-qualification-receipt.json'))).toBe(false)
    }
  )
  it.each(['stale run', 'missing shard', 'expired artifact', 'client bytes', 'scanner invocation'])(
    'rejects %s through CLI',
    (failure) => {
      const root = sandbox()
      const fixture = stageSyntheticLinuxCli(root)
      const admission = {
        run: fixture.admission.run,
        jobs: fixture.admission.jobs,
        artifacts: fixture.admission.artifacts,
      }
      if (failure === 'stale run') admission.run.head_sha = 'b'.repeat(40)
      if (failure === 'missing shard') admission.jobs.splice(5, 1)
      if (failure === 'expired artifact') admission.artifacts[0].expired = true
      if (failure === 'client bytes')
        fixture.put('evidence/client/client/dist/index.html', 'tampered actual bytes')
      if (failure === 'scanner invocation')
        fixture.put('evidence/supply-chain/container-trivy.json', { SchemaVersion: 2, Results: [] })
      fixture.put('evidence/linux-admission.json', admission)
      const result = run(
        root,
        'linux',
        subject,
        fixture.clientDigest,
        'release-target-policy-v5',
        'evidence'
      )
      expect(result.error).toBeUndefined()
      expect(result.status).not.toBe(0)
      expect(existsSync(join(root, 'linux-ci-receipt.json'))).toBe(false)
    }
  )
  it('accepts re-run attempt 2 when stale attempt-1 artifacts coexist with valid attempt-2 artifacts, and fails closed otherwise', () => {
    const runAttempt2 = (root, mutate) => {
      const fixture = stageSyntheticLinuxCli(root)
      const attempt2Start = '2000-01-01T01:00:00Z'
      const runInfo = { ...fixture.admission.run, run_attempt: 2, run_started_at: attempt2Start }
      const jobs = fixture.admission.jobs.map((job) => ({ ...job, run_attempt: 2 }))
      const staleAttempt1 = fixture.admission.artifacts.map((artifact) => ({
        ...artifact,
        created_at: '2000-01-01T00:05:00Z',
      }))
      const validAttempt2 = fixture.admission.artifacts.map((artifact) => ({
        ...artifact,
        id: artifact.id + 1000,
        created_at: '2000-01-01T01:05:00Z',
      }))
      const admission = { run: runInfo, jobs, artifacts: [...staleAttempt1, ...validAttempt2] }
      if (mutate) mutate(admission)
      fixture.put('evidence/linux-admission.json', admission)
      return spawnSync(
        process.execPath,
        [cli, 'linux', subject, fixture.clientDigest, 'release-target-policy-v5', 'evidence'],
        {
          cwd: root,
          encoding: 'utf8',
          env: {
            ...process.env,
            GITHUB_REPOSITORY: 'example/repo',
            GITHUB_RUN_ID: '101',
            GITHUB_RUN_ATTEMPT: '2',
            GITHUB_REF: 'refs/heads/master',
          },
        }
      )
    }

    const okRoot = sandbox()
    const okResult = runAttempt2(okRoot)
    expect(okResult.error).toBeUndefined()
    expect(okResult.status).toBe(0)
    const receipt = JSON.parse(readFileSync(join(okRoot, 'linux-ci-receipt.json'), 'utf8'))
    expect(receipt.evidence.run.run_attempt).toBe(2)
    expect(
      receipt.evidence.artifacts.every(
        (artifact) => artifact.id > 1000 && artifact.created_at === '2000-01-01T01:05:00Z'
      )
    ).toBe(true)

    const missingRoot = sandbox()
    const missingResult = runAttempt2(missingRoot, (admission) => {
      admission.artifacts = admission.artifacts.filter(
        (artifact) => !(artifact.name === 'coverage-html' && artifact.id > 1000)
      )
    })
    expect(missingResult.error).toBeUndefined()
    expect(missingResult.status).not.toBe(0)
    expect(existsSync(join(missingRoot, 'linux-ci-receipt.json'))).toBe(false)

    const duplicateRoot = sandbox()
    const duplicateResult = runAttempt2(duplicateRoot, (admission) => {
      const current = admission.artifacts.find(
        (artifact) => artifact.name === 'coverage-html' && artifact.id > 1000
      )
      admission.artifacts.push({
        ...current,
        id: current.id + 5000,
        created_at: '2000-01-01T01:06:00Z',
      })
    })
    expect(duplicateResult.error).toBeUndefined()
    expect(duplicateResult.status).not.toBe(0)
    expect(existsSync(join(duplicateRoot, 'linux-ci-receipt.json'))).toBe(false)
  })
  it('normalizes full synthetic gh wire results bound to actual sandbox EXE bytes', () => {
    const root = sandbox()
    put(root, 'package.json', { version: '1.17.0' })
    mkdirSync(join(root, 'evidence'))
    const names = ['NavSlides Editor Setup 1.17.0.exe', 'NavSlides Editor 1.17.0.exe']
    for (const name of names) put(root, `post-download/${name}`, `Synthetic bytes: ${name}`)
    const identity =
      'https://github.com/example/repo/.github/workflows/reusable-windows-qualification.yml@refs/tags/v1.17.0'
    const digests = Object.fromEntries(
      names.map((name) => [name, sha256(`Synthetic bytes: ${name}`)])
    )
    put(root, 'verification.json', [syntheticGhResult(digests, identity)])
    const result = run(root, 'attestation-windows', 'verification.json', subject, client, identity)
    expect(result.error).toBeUndefined()
    expect(result.status).toBe(0)
    expect(
      JSON.parse(readFileSync(join(root, 'evidence/attestation-policy.json'), 'utf8'))[0].verified
    ).toBe(true)
  })
  it('round-trips full synthetic receipt DAG under v5 and rejects a changed child through current CLI', () => {
    const root = sandbox()
    const fixture = stageSyntheticLinuxCli(root)
    const linux = run(
      root,
      'linux',
      subject,
      fixture.clientDigest,
      'release-target-policy-v5',
      'evidence'
    )
    expect(linux.status).toBe(0)
    const linuxReceipt = JSON.parse(readFileSync(join(root, 'linux-ci-receipt.json'), 'utf8'))
    const windowsReceipt = createHostReceipt({
      ...linuxReceipt,
      host: 'windows',
      parentReceiptHash: hashReceipt(linuxReceipt),
      ...syntheticWindowsLeaf(fixture.clientDigest),
    })
    fixture.put('receipts/linux-ci-receipt.json', linuxReceipt)
    fixture.put('receipts/windows-qualification-receipt.json', windowsReceipt)
    fixture.put('config/release-target-policy.json', realPolicy)
    const created = run(
      root,
      'create-root',
      subject,
      fixture.clientDigest,
      'release-target-policy-v5',
      'v1.17.0'
    )
    expect(created.status).toBe(0)
    const createdRoot = JSON.parse(readFileSync(join(root, 'green-sha-root-receipt.json'), 'utf8'))
    expect(createdRoot.physicalQualification).toMatchObject({
      officecliPhysical: 'not-selected',
      powerpointFidelity: 'not-selected',
      officecliClaim: false,
      powerpointFidelityClaim: false,
      disclosure: realPolicy.physicalQualification.disclosure,
    })
    const verified = run(root, 'verify-root', '.')
    expect(verified.status).toBe(0)
    const policyPath = 'config/release-target-policy.json'
    const rootPath = 'green-sha-root-receipt.json'
    const frozenRoot = readFileSync(join(root, rootPath), 'utf8')
    const originalPolicy = JSON.parse(readFileSync(join(root, policyPath), 'utf8'))
    fixture.put(policyPath, {
      ...originalPolicy,
      authenticode: { ...originalPolicy.authenticode, requireRfc3161Timestamp: false },
    })
    expect(run(root, 'verify-root', '.').status).toBe(1)
    expect(readFileSync(join(root, rootPath), 'utf8')).toBe(frozenRoot)
    expect(
      run(root, 'create-root', subject, fixture.clientDigest, 'release-target-policy-v5', 'v1.17.0')
        .status
    ).toBe(0)
    expect(run(root, 'verify-root', '.').status).toBe(0)
    fixture.put(policyPath, originalPolicy)
    expect(run(root, 'verify-root', '.').status).toBe(1)
    fixture.put(rootPath, frozenRoot)
    expect(run(root, 'verify-root', '.').status).toBe(0)
    for (const policyDigest of [undefined, 'b'.repeat(64)]) {
      fixture.put(rootPath, { ...JSON.parse(frozenRoot), policyDigest })
      expect(run(root, 'verify-root', '.').status).toBe(1)
    }
    fixture.put(rootPath, frozenRoot)
    for (const policy of [
      { GITHUB_REPOSITORY: '', GITHUB_REF: 'refs/tags/v1.17.0' },
      { GITHUB_REPOSITORY: 'example/repo', GITHUB_REF: '' },
      { GITHUB_REPOSITORY: 'example/repo', GITHUB_REF: 'refs/heads/unapproved' },
    ]) {
      const denied = spawnSync(process.execPath, [cli, 'verify-root', '.'], {
        cwd: root,
        encoding: 'utf8',
        env: { ...process.env, ...policy },
      })
      expect(denied.error).toBeUndefined()
      expect(denied.status).not.toBe(0)
    }
    windowsReceipt.artifacts['portable-exe'].sha256 = 'f'.repeat(64)
    fixture.put('windows-qualification-receipt.json', windowsReceipt)
    const tampered = run(root, 'verify-root', '.')
    expect(tampered.status).not.toBe(0)
  })
})
