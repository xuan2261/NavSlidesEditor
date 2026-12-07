import fs from 'node:fs/promises'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const launcherRoot = path.join(process.cwd(), 'native', 'windows-officecli-launcher')

async function source(relativePath) {
  return fs.readFile(path.join(launcherRoot, relativePath), 'utf8')
}

describe('Windows OfficeCLI containment launcher source contract', () => {
  it('builds a static Win32 launcher with its containment implementation', async () => {
    const cargoToml = await source('Cargo.toml')
    const cargoConfig = await source('.cargo/config.toml')
    expect(cargoToml).toContain('name = "officecli-containment-launcher"')
    expect(cargoToml).toContain('version = "1.0.0"')
    expect(cargoToml).toContain('windows-sys')
    expect(cargoConfig).toContain('target_env = "msvc"')
    expect(cargoConfig).toContain('+crt-static')
  })

  it('requires job assignment before a target process resumes', async () => {
    const launch = await source('src/win32/launch.rs')
    const job = await source('src/win32/job.rs')
    expect(launch).toContain('CREATE_SUSPENDED')
    expect(launch).toContain('CREATE_UNICODE_ENVIRONMENT')
    expect(launch).toContain('job.assign(process.hProcess)')
    expect(job).toContain('AssignProcessToJobObject')
    expect(launch).toContain('ResumeThread(process.hThread)')
    expect(launch.indexOf('job.assign(process.hProcess)')).toBeLessThan(
      launch.indexOf('ResumeThread(process.hThread)')
    )
  })

  it('uses a kill-on-close job and waits for the process tree to drain', async () => {
    const job = await source('src/win32/job.rs')
    expect(job).toContain('JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE')
    expect(job).toContain('JOB_OBJECT_MSG_ACTIVE_PROCESS_ZERO')
    expect(job).toContain('GetQueuedCompletionStatus')
    expect(job).toContain('TerminateJobObject')
    expect(job).toContain('GetTickCount64')
  })

  it('accepts only bounded validate requests and emits a terminal receipt', async () => {
    const protocol = await source('src/protocol.rs')
    expect(protocol).toContain('raw.operation != "validate"')
    expect(protocol).toContain('"officecli-containment-receipt-v1"')
    expect(protocol).toContain('MAX_REQUEST_BYTES')
    expect(protocol).toContain('take(MAX_REQUEST_BYTES + 1)')
    expect(protocol).toContain('String::from_utf8')
  })

  it('passes one-shot, no-update, and safe-quoting guards to the OfficeCLI target', async () => {
    const launch = await source('src/win32/launch.rs')
    expect(launch).toContain('SystemRoot=')
    expect(launch).toContain('OFFICECLI_NO_AUTO_RESIDENT=1')
    expect(launch).toContain('OFFICECLI_SKIP_UPDATE=1')
    expect(launch).toContain('quote_arg')
  })

  it('serializes receipt hashes with the qualification casing', async () => {
    const hasher = await source('src/sha256.rs')
    expect(hasher).toContain('Sha256')
    expect(hasher).toContain('{byte:02X}')
  })
})
