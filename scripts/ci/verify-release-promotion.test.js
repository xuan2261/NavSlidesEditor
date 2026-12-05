import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { verifyReleasePromotion } from './verify-release-promotion.mjs'

const sha = (character) => character.repeat(64)
const subjectSha = 'a'.repeat(40)
const digest = (value) => createHash('sha256').update(value).digest('hex')

function evidence() {
  const report = Buffer.from(
    '{"Results":[{"Vulnerabilities":[{"VulnerabilityID":"CVE-2025-0001","PkgName":"libc6","InstalledVersion":"2.41","Severity":"HIGH"}]}]}\n'
  )
  const sbom = Buffer.from('{"spdxVersion":"SPDX-2.3"}\n')
  const imageDigest = `sha256:${sha('b')}`
  const scanReceipt = {
    status: 'risk-accepted',
    securityStatus: 'advisory',
    subject: { imageDigest, sbomSha256: `sha256:${digest(sbom)}` },
    scan: {
      status: 'completed',
      trivyReportSha256: `sha256:${digest(report)}`,
      vulnerabilityCount: 1,
    },
    unapprovedFindings: { status: 'risk-accepted', count: 1 },
  }
  const scanReceiptBytes = Buffer.from(JSON.stringify(scanReceipt))
  const manifest = { subject: { sha: subjectSha }, artifact: { identity: sha('c') } }
  const manifestBytes = Buffer.from(JSON.stringify(manifest))
  return {
    subjectSha,
    ciHeadSha: subjectSha,
    checkoutSha: subjectSha,
    tag: 'v1.17.0-rc.1',
    packageVersion: '1.17.0',
    policy: {
      policyVersion: 'release-target-policy-v5',
      targets: { windows: { requiredGates: ['electron-runtime-closure', 'attestation'] } },
      physicalQualification: {
        officecliPhysical: 'not-selected',
        powerpointFidelity: 'not-selected',
        officecliClaim: false,
        powerpointFidelityClaim: false,
      },
      containerSecurityAdvisory: { mode: 'user-risk-accepted', securityPassClaim: false },
    },
    vulnerabilityPolicy: {
      failSeverities: ['HIGH', 'CRITICAL'],
      exceptions: [],
      unapprovedFindingDisposition: {
        status: 'risk-accepted',
        maxCount: 2,
        baselineIds: ['CVE-2025-0001'],
      },
    },
    root: {
      status: 'passed',
      subjectSha,
      clientDigest: digest(manifestBytes),
      policyVersion: 'release-target-policy-v5',
      releaseTag: 'v1.17.0-rc.1',
      children: {
        'linux-ci': { status: 'passed' },
        windows: { status: 'passed' },
        'linux-desktop': { status: 'not-selected' },
        'macos-desktop': { status: 'not-selected' },
      },
      physicalQualification: {
        officecliPhysical: 'not-selected',
        powerpointFidelity: 'not-selected',
        officecliClaim: false,
        powerpointFidelityClaim: false,
      },
      containerSecurityAdvisory: {
        mode: 'user-risk-accepted',
        status: 'risk-accepted',
        receiptHash: digest(scanReceiptBytes),
        securityPassClaim: false,
      },
    },
    manifest,
    manifestBytes,
    imageDigest,
    scanReceipt,
    scanReceiptBytes,
    report,
    sbom,
  }
}

describe('release Docker promotion', () => {
  it('accepts exact-subject image and candid risk-accepted scan evidence', () => {
    expect(verifyReleasePromotion(evidence())).toMatchObject({
      subjectSha,
      imageDigest: `sha256:${sha('b')}`,
      securityStatus: 'advisory',
    })
  })

  it('rejects a scan detached from the published image', () => {
    const input = evidence()
    input.scanReceipt.subject.imageDigest = `sha256:${sha('d')}`
    expect(() => verifyReleasePromotion(input)).toThrow(/scan image digest/i)
  })

  it('rejects a risk-accepted root pretending to have security pass', () => {
    const input = evidence()
    input.root.containerSecurityAdvisory.securityPassClaim = true
    expect(() => verifyReleasePromotion(input)).toThrow(/security pass/i)
  })

  it('rejects a clean scan receipt when its raw report still has critical findings', () => {
    const input = evidence()
    input.scanReceipt.status = 'passed'
    input.scanReceipt.securityStatus = 'passed'
    input.scanReceipt.unapprovedFindings = { status: 'none', count: 0 }
    input.scanReceiptBytes = Buffer.from(JSON.stringify(input.scanReceipt))
    input.root.containerSecurityAdvisory.status = 'passed'
    input.root.containerSecurityAdvisory.receiptHash = digest(input.scanReceiptBytes)
    expect(() => verifyReleasePromotion(input)).toThrow(/Trivy finding count/i)
  })

  it('rejects changed raw Trivy bytes even when the scan receipt is unchanged', () => {
    const input = evidence()
    input.report = Buffer.from('{"Results":[]}\n')
    expect(() => verifyReleasePromotion(input)).toThrow(/Trivy report digest/i)
  })

  it('rejects green roots missing the Windows qualification gate', () => {
    const input = evidence()
    input.root.children.windows.status = 'not-selected'
    expect(() => verifyReleasePromotion(input)).toThrow(
      /Windows receipt did not pass qualification/i
    )
  })

  it('rejects missing or false physicalQualification claims for unselected physical gates', () => {
    const missing = evidence()
    delete missing.root.physicalQualification
    expect(() => verifyReleasePromotion(missing)).toThrow(
      /physical qualification claim is forbidden/i
    )

    for (const field of ['officecliClaim', 'powerpointFidelityClaim']) {
      const rootClaim = evidence()
      rootClaim.root.physicalQualification[field] = true
      expect(() => verifyReleasePromotion(rootClaim)).toThrow(
        /physical qualification claim is forbidden/i
      )

      const policyClaim = evidence()
      policyClaim.policy.physicalQualification[field] = true
      expect(() => verifyReleasePromotion(policyClaim)).toThrow(
        /physical qualification claim is forbidden/i
      )
    }
  })

  it('rejects findings exceeding maxCount or outside baselineIds', () => {
    const overCount = evidence()
    overCount.vulnerabilityPolicy.unapprovedFindingDisposition.maxCount = 0
    expect(() => verifyReleasePromotion(overCount)).toThrow(/risk acceptance/i)

    const outsideBaseline = evidence()
    outsideBaseline.vulnerabilityPolicy.unapprovedFindingDisposition.baselineIds = ['CVE-OTHER']
    expect(() => verifyReleasePromotion(outsideBaseline)).toThrow(/risk acceptance/i)
  })
})
