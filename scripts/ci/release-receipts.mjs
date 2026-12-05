import { readFile, writeFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { assertLinuxLeafEvidence } from './release-evidence-producer.mjs'
import { assertWindowsLeafEvidence } from './windows-verification-evidence.mjs'
import {
  SHA256,
  assertCommon,
  assertHex,
  canonicalJson,
  hashCanonical,
} from './release-receipt-canonical.mjs'

export const hashReceipt = hashCanonical

export function createQualificationId(common) {
  const identity = {
    clientDigest: common.clientDigest,
    lockHashes: common.lockHashes,
    policyVersion: common.policyVersion,
    schemaVersion: common.schemaVersion,
    subjectSha: common.subjectSha,
  }
  assertCommon({ ...common, qualificationId: 'pending' })
  return hashCanonical(identity)
}

export function createHostReceipt(input) {
  const receipt = {
    schemaVersion: input.schemaVersion,
    policyVersion: input.policyVersion,
    qualificationId: input.qualificationId,
    host: input.host,
    status: input.status,
    subjectSha: input.subjectSha,
    clientDigest: input.clientDigest,
    lockHashes: input.lockHashes,
    ...(input.parentReceiptHash ? { parentReceiptHash: input.parentReceiptHash } : {}),
    gates: input.gates,
    artifacts: input.artifacts ?? {},
    ...(input.evidence ? { evidence: input.evidence } : {}),
  }
  assertCommon(receipt)
  if (receipt.qualificationId !== createQualificationId(receipt)) {
    throw new Error('qualificationId mismatch')
  }
  if (!['passed', 'failed'].includes(receipt.status)) throw new Error('invalid host status')
  if (!receipt.host || !receipt.gates || Object.keys(receipt.gates).length === 0) {
    throw new Error('host and gates are required')
  }
  for (const [name, digest] of Object.entries(receipt.gates)) {
    assertHex(digest, SHA256, `gates.${name}`)
  }
  return receipt
}

export function createNotSelectedReceipt(input) {
  const receipt = {
    schemaVersion: input.schemaVersion,
    policyVersion: input.policyVersion,
    qualificationId: input.qualificationId,
    host: input.host,
    status: 'not-selected',
    subjectSha: input.subjectSha,
    clientDigest: input.clientDigest,
    lockHashes: input.lockHashes,
    parentReceiptHash: input.parentReceiptHash,
    gates: {},
    artifacts: {},
  }
  assertCommon(receipt)
  if (receipt.qualificationId !== createQualificationId(receipt)) {
    throw new Error('qualificationId mismatch')
  }
  assertHex(receipt.parentReceiptHash, SHA256, 'parentReceiptHash')
  return receipt
}

function verifyChild(receipt, common, host, linuxHash) {
  assertCommon(receipt, common)
  if (canonicalJson(receipt.lockHashes) !== canonicalJson(common.lockHashes)) {
    throw new Error(`${host} lock hashes mismatch`)
  }
  if (receipt.qualificationId !== createQualificationId(receipt)) {
    throw new Error(`${host} qualificationId mismatch`)
  }
  if (receipt.host !== host) throw new Error(`${host} receipt missing`)
  if (host !== 'linux-ci' && receipt.parentReceiptHash !== linuxHash) {
    throw new Error(`${host} parent receipt hash mismatch`)
  }
}

export function createGreenShaRoot(input) {
  const { policy, linuxReceipt: linux } = input
  if (linux.host !== 'linux-ci' || linux.status !== 'passed')
    throw new Error('Linux receipt failed')
  assertCommon(linux)
  if (
    policy.policyVersion !== linux.policyVersion ||
    (policy.receiptSchemaVersion !== undefined &&
      policy.receiptSchemaVersion !== linux.schemaVersion)
  ) {
    throw new Error('receipt policy version mismatch')
  }
  if (linux.qualificationId !== createQualificationId(linux)) {
    throw new Error('Linux qualificationId mismatch')
  }
  assertLinuxLeafEvidence(linux)
  if (
    policy.targets?.windows?.selected !== true ||
    policy.targets?.['linux-ci']?.selected !== true
  ) {
    throw new Error('Linux and Windows are mandatory release targets')
  }
  const linuxTarget = policy.targets['linux-ci']
  for (const gate of linuxTarget?.requiredGates ?? []) {
    if (!linux.gates[gate]) throw new Error(`linux-ci missing required gate ${gate}`)
  }
  const linuxHash = hashReceipt(linux)
  const receipts = {
    windows: input.windowsReceipt,
    'linux-desktop': input.linuxDesktopReceipt,
    'macos-desktop': input.macosDesktopReceipt,
  }
  for (const [host, receipt] of Object.entries(receipts)) {
    verifyChild(receipt, linux, host, linuxHash)
    const target = policy.targets[host]
    const expectedStatus = target.selected ? 'passed' : 'not-selected'
    if (receipt.status !== expectedStatus) throw new Error(`${host} must be ${expectedStatus}`)
    for (const gate of target.requiredGates ?? []) {
      if (!receipt.gates[gate]) throw new Error(`${host} missing required gate ${gate}`)
      assertHex(receipt.gates[gate], SHA256, `${host}.gates.${gate}`)
    }
  }
  const winReceipt = input.windowsReceipt
  const isUnsigned =
    winReceipt.evidence?.signingMode === 'authenticode-unsigned' ||
    Boolean(winReceipt.gates?.['authenticode-unsigned'])
  const signingGates = isUnsigned
    ? (policy.targets.windows.signingGates?.unsigned ?? ['authenticode-unsigned'])
    : (policy.targets.windows.signingGates?.signed ?? [
        'authenticode',
        'post-download-authenticode',
      ])
  for (const gate of signingGates) {
    if (!winReceipt.gates[gate]) throw new Error(`windows missing required signing gate ${gate}`)
    assertHex(winReceipt.gates[gate], SHA256, `windows.gates.${gate}`)
  }
  const expectedKinds = policy.targets.windows.publicArtifacts
  if (
    !Array.isArray(expectedKinds) ||
    canonicalJson([...expectedKinds].sort()) !== canonicalJson(['nsis-exe', 'portable-exe'])
  ) {
    throw new Error('Windows NSIS and portable artifact policy is required')
  }
  const artifacts = winReceipt.artifacts
  if (
    expectedKinds.length &&
    (Object.keys(artifacts).length !== expectedKinds.length ||
      expectedKinds.some((kind) => !artifacts[kind]))
  )
    throw new Error('Windows artifact kind set is incomplete')
  for (const kind of expectedKinds) {
    assertHex(artifacts[kind].sha256, SHA256, `windows.${kind}.sha256`)
    assertHex(artifacts[kind].evidenceHash, SHA256, `windows.${kind}.evidenceHash`)
    if (!artifacts[kind].path?.endsWith('.exe')) throw new Error('Windows artifact path is invalid')
  }
  const winRequiredGates = policy.targets.windows.requiredGates ?? []
  const needOffice = winRequiredGates.includes('officecli-physical')
  const needFidelity = winRequiredGates.includes('fidelity-powerpoint')
  const producerRuns = [linux.evidence.run.id]
  if (needOffice || winReceipt.evidence?.office) {
    producerRuns.push(winReceipt.evidence?.office?.producer?.run?.id)
  }
  if (needFidelity || winReceipt.evidence?.fidelity) {
    producerRuns.push(winReceipt.evidence?.fidelity?.producer?.run?.id)
  }
  if (
    producerRuns.some((id) => id === undefined || id === null) ||
    new Set(producerRuns).size !== producerRuns.length
  ) {
    throw new Error('CI/OfficeCLI/PowerPoint producer run IDs must be distinct')
  }
  assertWindowsLeafEvidence(winReceipt, input.windowsAttestationPolicy, policy)
  let physicalQualification
  if (policy.physicalQualification) {
    if (
      (!needOffice && policy.physicalQualification.officecliClaim !== false) ||
      (!needFidelity && policy.physicalQualification.powerpointFidelityClaim !== false) ||
      (!needOffice &&
        winReceipt.evidence?.physicalQualification &&
        winReceipt.evidence.physicalQualification.officecliClaim !== false) ||
      (!needFidelity &&
        winReceipt.evidence?.physicalQualification &&
        winReceipt.evidence.physicalQualification.powerpointFidelityClaim !== false)
    ) {
      throw new Error('physical qualification claim is forbidden for unselected gates')
    }
    physicalQualification = {
      officecliPhysical: needOffice
        ? 'passed'
        : (policy.physicalQualification.officecliPhysical ?? 'not-selected'),
      powerpointFidelity: needFidelity
        ? 'passed'
        : (policy.physicalQualification.powerpointFidelity ?? 'not-selected'),
      ...(policy.physicalQualification.scope ? { scope: policy.physicalQualification.scope } : {}),
      officecliClaim: needOffice,
      powerpointFidelityClaim: needFidelity,
      ...(typeof policy.physicalQualification.disclosure === 'string' &&
      policy.physicalQualification.disclosure.trim()
        ? { disclosure: policy.physicalQualification.disclosure }
        : {}),
    }
  }
  let containerSecurityAdvisory
  if (policy.containerSecurityAdvisory) {
    if (
      policy.containerSecurityAdvisory.mode !== 'user-risk-accepted' ||
      policy.containerSecurityAdvisory.securityPassClaim !== false
    ) {
      throw new Error('security pass claim is forbidden for accepted advisory risk')
    }
    containerSecurityAdvisory = {
      mode: policy.containerSecurityAdvisory.mode,
      status: linux.evidence.supplyChainStatus ?? 'risk-accepted',
      receiptHash:
        linux.evidence.files?.supplyChain?.['container-supply-chain-receipt.json'] ??
        hashCanonical(linux.evidence.files?.supplyChain ?? {}),
      securityPassClaim: false,
    }
  }
  const signing = isUnsigned
    ? {
        mode: 'authenticode-unsigned',
        signed: false,
        unsignedReleaseDisclosure: policy.authenticode.unsignedReleaseDisclosure,
      }
    : policy.authenticode?.mode === 'optional'
      ? { mode: 'signed', signed: true }
      : undefined
  return {
    schemaVersion: linux.schemaVersion,
    policyVersion: linux.policyVersion,
    policyDigest: hashReceipt(policy),
    qualificationId: linux.qualificationId,
    status: 'passed',
    subjectSha: linux.subjectSha,
    clientDigest: linux.clientDigest,
    lockHashes: linux.lockHashes,
    artifacts: winReceipt.artifacts,
    ...(containerSecurityAdvisory ? { containerSecurityAdvisory } : {}),
    ...(physicalQualification ? { physicalQualification } : {}),
    ...(signing ? { signing } : {}),
    ...(input.releaseTag ? { releaseTag: input.releaseTag } : {}),
    ...(input.workflow ? { workflow: input.workflow } : {}),
    children: Object.fromEntries(
      [['linux-ci', linux], ...Object.entries(receipts)].map(([host, receipt]) => [
        host,
        { hash: hashReceipt(receipt), status: receipt.status },
      ])
    ),
  }
}

async function main() {
  const [operation, inputPath, outPath] = process.argv.slice(2)
  if (!operation || !inputPath || !outPath) throw new Error('usage: <operation> <input> <out>')
  const input = JSON.parse(await readFile(inputPath, 'utf8'))
  let result
  if (operation === 'qualification-id') result = { qualificationId: createQualificationId(input) }
  else if (operation === 'host') result = createHostReceipt(input)
  else if (operation === 'not-selected') result = createNotSelectedReceipt(input)
  else if (operation === 'root') {
    const load = async (path) => JSON.parse(await readFile(path, 'utf8'))
    result = createGreenShaRoot({
      policy: await load(input.policy),
      windowsAttestationPolicy: {
        repository: process.env.GITHUB_REPOSITORY,
        ref: process.env.GITHUB_REF,
      },
      linuxReceipt: await load(input.linuxReceipt),
      windowsReceipt: await load(input.windowsReceipt),
      linuxDesktopReceipt: await load(input.linuxDesktopReceipt),
      macosDesktopReceipt: await load(input.macosDesktopReceipt),
    })
  } else throw new Error(`unknown operation ${operation}`)
  await writeFile(outPath, canonicalJson(result))
  process.stdout.write(`${hashReceipt(result)}\n`)
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main().catch((error) => {
    console.error(error.message)
    process.exitCode = 1
  })
}
