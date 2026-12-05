import { afterEach, describe, expect, it } from 'vitest'
import { existsSync, mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { spawnSync } from 'node:child_process'
import {
  assertWindowsLeafEvidence,
  classifyWindowsArtifacts,
  isSupportedGhAttestationVersion,
  normalizeGhAttestations,
} from './windows-verification-evidence.mjs'
import { createPhysicalReleaseEnvelope } from './physical-release-envelope.mjs'
import { createHostReceipt, createQualificationId } from './release-receipts.mjs'
import { sha256 } from './release-receipt-canonical.mjs'
import {
  syntheticSubject,
  syntheticClient,
  syntheticGhResult,
  syntheticRun,
  syntheticArtifact,
  syntheticPhysicalReceipt,
  syntheticWindowsLeaf,
  pinnedManifest,
} from './release-evidence-test-support.mjs'
import genuineGh from './fixtures/gh-v2.83.2-upstream-success.json'
import genuineProvenance from './fixtures/gh-v2.83.2-upstream-success.provenance.json'
const cli = resolve('scripts/ci/release-receipt-workflow.mjs')
const realPolicy = JSON.parse(readFileSync(resolve('config/release-target-policy.json'), 'utf8'))
const roots = []
afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true })
})
describe('independent Windows verification producer', () => {
  it.skipIf(process.platform !== 'win32')(
    'emits one JSON document at the real PowerShell capture output seam',
    () => {
      // Exercise only real .NET collection output and the production serialization block.
      // Synthetic certificate fields/bytes do not prove signature, chain or RFC3161 trust.
      const source = readFileSync(resolve('scripts/ci/windows-verification-evidence.mjs'), 'utf8')
      const capture = source.match(/const CAPTURE = String\.raw`([\s\S]*?)`/)[1]
      const policyAdd = capture.split('\n').find((line) => line.includes('ApplicationPolicy.Add('))
      const output = capture.slice(capture.indexOf("@{ status='Valid';"))
      const root = mkdtempSync(join(tmpdir(), 'navslides-powershell-output-'))
      roots.push(root)
      const exe = join(root, 'synthetic-output-seam.exe')
      writeFileSync(exe, 'Not a signed executable; serialization seam only')
      const script = `$ErrorActionPreference = 'Stop'
      $at = [datetime]::Parse('2000-01-01T00:00:00Z').ToUniversalTime()
      $s = @{SignerCertificate=@{Subject='CN=Output seam';Thumbprint='synthetic';NotBefore=$at;NotAfter=$at}}
      foreach ($oid in @('1.3.6.1.5.5.7.3.3', '1.3.6.1.5.5.7.3.8')) {
        $chain = [Security.Cryptography.X509Certificates.X509Chain]::new()
        $pair = @($null, $oid)
        ${policyAdd}
        $chain.Dispose()
      }
      ${output}`
      const result = spawnSync('pwsh', ['-NoProfile', '-NonInteractive', '-Command', script], {
        encoding: 'utf8',
        env: { ...process.env, NS_VERIFY_EXE: exe },
      })
      expect(result.error).toBeUndefined()
      expect(result.status).toBe(0)
      const signature = JSON.parse(result.stdout)
      expect(signature).toEqual({
        status: 'Valid',
        signerSubject: 'CN=Output seam',
        signerThumbprint: 'synthetic',
        certificate: {
          notBefore: '2000-01-01T00:00:00.0000000Z',
          notAfter: '2000-01-01T00:00:00.0000000Z',
        },
        chainTrusted: true,
        timestamp: { type: 'RFC3161', trusted: true, value: '2000-01-01T00:00:00.0000000Z' },
        sha256: sha256(readFileSync(exe)),
      })
      expect(result.stdout.trim()).toMatch(/^\{.*\}$/)
    }
  )
  it('rejects post-download signer declarations without running an independent verifier', () => {
    const root = mkdtempSync(join(tmpdir(), 'navslides-signature-negative-'))
    roots.push(root)
    mkdirSync(join(root, 'evidence/signer'), { recursive: true })
    const name = 'NavSlides Editor Setup 1.17.0.exe'
    writeFileSync(join(root, name), 'Synthetic bytes; not a signed executable')
    const signature = {
      status: 'Valid',
      signerSubject: 'Synthetic signer',
      signerThumbprint: 'A'.repeat(40),
      timestamp: { type: 'RFC3161', trusted: true, value: '2000-01-01T00:00:00Z' },
    }
    writeFileSync(join(root, 'evidence/signer', name + '.json'), JSON.stringify({ signature }))
    writeFileSync(
      join(root, 'evidence', name + '.json'),
      JSON.stringify({ path: name, preUpload: signature })
    )
    const result = spawnSync(process.execPath, [cli, 'authenticode-post', name, 'evidence'], {
      cwd: root,
      encoding: 'utf8',
      env: { ...process.env, WINDOWS_VERIFIER_SCRIPT: '', WINDOWS_VERIFIER_SHA256: '' },
    })
    expect(result.error).toBeUndefined()
    expect(result.status).not.toBe(0)
    expect(existsSync(join(root, 'evidence', name + '.verification.json'))).toBe(false)
  })
  it('parses gh2.83.2 certificate identity and statement subjects, not predicate declarations', () => {
    const identity =
      'https://github.com/example/repo/.github/workflows/reusable-windows-qualification.yml@refs/tags/v1.17.0'
    const digests = { 'installer.exe': 'd'.repeat(64), 'portable.exe': 'e'.repeat(64) }
    const expected = {
      subjectSha: syntheticSubject,
      clientDigest: syntheticClient,
      workflowIdentity: identity,
    }
    const raw = [syntheticGhResult(digests, identity)]
    expect(normalizeGhAttestations(raw, digests, expected)).toMatchObject([
      { verified: true, subjectSha: syntheticSubject },
    ])
    for (const key of [
      'issuer',
      'subjectAlternativeName',
      'buildSignerURI',
      'sourceRepositoryURI',
      'sourceRepositoryDigest',
    ]) {
      const wrong = structuredClone(raw)
      wrong[0].verificationResult.signature.certificate[key] = 'unauthorized'
      expect(() => normalizeGhAttestations(wrong, digests, expected)).toThrow()
    }
    const wrongDigest = structuredClone(raw)
    wrongDigest[0].verificationResult.statement.subject[1].digest.sha256 = 'f'.repeat(64)
    expect(() => normalizeGhAttestations(wrongDigest, digests, expected)).toThrow()
    const noBundle = structuredClone(raw)
    noBundle[0].attestation.bundle = {}
    expect(() => normalizeGhAttestations(noBundle, digests, expected)).toThrow()
  })
  it('accepts the actual pinned gh verified upstream wire shape under an exact source policy', () => {
    // Authentically verified upstream Python-wheel output, not Windows qualification.
    const expected = {
      subjectSha: genuineProvenance.sourceRepositoryDigest,
      workflowIdentity: genuineProvenance.workflowIdentity,
      clientDigest: '0'.repeat(64),
    }
    const digests = { [genuineProvenance.artifactName]: genuineProvenance.artifactSha256 }
    expect(normalizeGhAttestations(genuineGh, digests, expected)).toMatchObject([
      { verified: true },
    ])
  })
  it('accepts gh attestation verifier 2.x >= 2.83.2 and rejects older or incompatible majors', () => {
    for (const valid of [
      'gh version 2.83.2 (2025-12-10)\n',
      'gh version 2.84.0 (2026-01-15)\n',
      'gh version 2.103.3 (2026-10-26)\nhttps://github.com/cli/cli/releases/tag/v2.103.3\n',
      'gh version 2.106.1 (2026-12-04)',
    ]) {
      expect(isSupportedGhAttestationVersion(valid), valid).toBe(true)
    }
    for (const invalid of [
      '',
      'gh version 2.83.1 (2025-12-01)',
      'gh version 2.82.9 (2025-11-01)',
      'gh version 1.99.0 (2024-01-01)',
      'gh version 3.0.0 (2027-01-01)',
      'not-a-version',
    ]) {
      expect(isSupportedGhAttestationVersion(invalid), invalid).toBe(false)
    }
  })
  it.each([
    [['NavSlides Editor Setup 1.17.0.exe']],
    [['NavSlides Editor 1.17.0.exe']],
    [['NavSlides Editor Setup 1.16.0.exe', 'NavSlides Editor 1.17.0.exe']],
    [['NavSlides Editor Setup 1.17.0.exe', 'NavSlides Editor 1.17.0.exe', 'extra.exe']],
  ])('rejects incomplete or wrong-version Windows artifacts %j', (names) => {
    expect(() => classifyWindowsArtifacts(names, '1.17.0')).toThrow(/completeness/)
  })
  it('retains authoritative schema2 OfficeCLI raw bytes scope and limitations', () => {
    const raw = syntheticPhysicalReceipt()
    const rawBytes = Buffer.from(JSON.stringify(raw))
    const run = syntheticRun(
      202,
      '.github/workflows/synthetic-officecli-test-double.yml',
      'workflow_dispatch'
    )
    const artifact = syntheticArtifact('officecli-test-double', run)
    const expected = {
      subjectSha: syntheticSubject,
      clientDigest: syntheticClient,
      runId: run.id,
      workflow: run.path,
      ref: 'master',
      event: run.event,
      repository: run.repository.full_name,
      artifactName: artifact.name,
    }
    const admission = { run, artifact, rawHash: sha256(rawBytes), clientDigest: syntheticClient }
    const input = { rawBytes, manifest: pinnedManifest, admission, expected }
    const envelope = createPhysicalReleaseEnvelope(input)
    expect(envelope.raw).toEqual(raw)
    expect(envelope.rawHash).toBe(sha256(rawBytes))
    expect(envelope.claimScope).toBe('local-physical-feasibility')
    expect(envelope.limitations).toEqual(raw.processPolicy.limitations)
    const wrong = structuredClone(raw)
    wrong.subject.commit = 'b'.repeat(40)
    expect(() =>
      createPhysicalReleaseEnvelope({ ...input, rawBytes: Buffer.from(JSON.stringify(wrong)) })
    ).toThrow()
    expect(() =>
      createPhysicalReleaseEnvelope({
        ...input,
        admission: { ...admission, rawHash: 'f'.repeat(64) },
      })
    ).toThrow()
    expect(() =>
      createPhysicalReleaseEnvelope({ ...input, expected: { ...expected, runId: 303 } })
    ).toThrow()
  })
  it('validates Windows leaf evidence under v5 without physical envelopes and fails closed on opt-in or tampered physical claims', () => {
    const attestationPolicy = { repository: 'example/repo', ref: 'refs/tags/v1.17.0' }
    const makeReceipt = (options = {}) => {
      const common = {
        schemaVersion: 'release-receipt-v1',
        policyVersion: realPolicy.policyVersion,
        subjectSha: syntheticSubject,
        clientDigest: syntheticClient,
        lockHashes: { workspace: 'd'.repeat(64), electron: 'e'.repeat(64) },
      }
      return createHostReceipt({
        ...common,
        qualificationId: createQualificationId(common),
        host: 'windows',
        status: 'passed',
        parentReceiptHash: '1'.repeat(64),
        ...syntheticWindowsLeaf(syntheticClient, {
          unsignedReleaseDisclosure: realPolicy.authenticode.unsignedReleaseDisclosure,
          ...options,
        }),
      })
    }

    expect(() =>
      assertWindowsLeafEvidence(makeReceipt(), attestationPolicy, realPolicy)
    ).not.toThrow()
    expect(() =>
      assertWindowsLeafEvidence(makeReceipt({ unsigned: true }), attestationPolicy, realPolicy)
    ).not.toThrow()

    const missingRuntime = makeReceipt()
    delete missingRuntime.gates['electron-runtime-closure']
    expect(() => assertWindowsLeafEvidence(missingRuntime, attestationPolicy, realPolicy)).toThrow(
      /electron-runtime-closure/
    )

    const falseClaim = makeReceipt()
    falseClaim.evidence.physicalQualification.powerpointFidelityClaim = true
    expect(() => assertWindowsLeafEvidence(falseClaim, attestationPolicy, realPolicy)).toThrow(
      /physical qualification claim is forbidden/
    )

    const strayGate = makeReceipt()
    strayGate.gates['officecli-physical'] = 'f'.repeat(64)
    expect(() => assertWindowsLeafEvidence(strayGate, attestationPolicy, realPolicy)).toThrow(
      /Windows actual leaf evidence is required/
    )

    const optInPolicy = structuredClone(realPolicy)
    optInPolicy.targets.windows.requiredGates = [
      'electron-runtime-closure',
      'officecli-physical',
      'fidelity-powerpoint',
      'attestation',
    ]
    expect(() => assertWindowsLeafEvidence(makeReceipt(), attestationPolicy, optInPolicy)).toThrow(
      /Windows actual leaf evidence is required/
    )
    expect(() => assertWindowsLeafEvidence(makeReceipt(), attestationPolicy, null)).toThrow(
      /Windows actual leaf evidence is required/
    )
    expect(() =>
      assertWindowsLeafEvidence(
        makeReceipt({ includePhysical: true }),
        attestationPolicy,
        optInPolicy
      )
    ).not.toThrow()

    const tamperedFidelity = makeReceipt({ includePhysical: true })
    tamperedFidelity.evidence.fidelity.evaluation.gate.qualification.verdict = 'failed'
    expect(() =>
      assertWindowsLeafEvidence(tamperedFidelity, attestationPolicy, realPolicy)
    ).toThrow(/leaf binding mismatch/)
  })
})
