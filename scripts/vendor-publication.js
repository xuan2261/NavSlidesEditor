const crypto = require('node:crypto')
const fs = require('node:fs')
const path = require('node:path')

function removePath(target) {
  if (fs.existsSync(target)) fs.rmSync(target, { force: true, recursive: true })
}

function resolveDestination(root, relativePath) {
  const destination = path.resolve(root, relativePath)
  const relative = path.relative(root, destination)
  if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) {
    throw new Error(`Invalid vendor destination: ${relativePath}`)
  }
  return destination
}

function copySource(source, destination) {
  fs.mkdirSync(path.dirname(destination), { recursive: true })
  const stat = fs.statSync(source)
  if (stat.isDirectory()) {
    fs.cpSync(source, destination, { recursive: true })
    return
  }
  if (!stat.isFile()) throw new Error(`Unsupported vendor source: ${source}`)
  fs.copyFileSync(source, destination)
}

const DEFAULT_TIMEOUT_MS = 20000
const DEFAULT_MAX_ATTEMPTS = 3
const DEFAULT_RETRY_DELAY_MS = 500

function hashBuffer(buffer) {
  return crypto.createHash('sha256').update(buffer).digest('hex')
}

function hashFile(filePath) {
  return hashBuffer(fs.readFileSync(filePath))
}

function collectFiles(root, directory = root) {
  const files = []
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const entryPath = path.join(directory, entry.name)
    if (entry.isDirectory()) {
      files.push(...collectFiles(root, entryPath))
    } else if (entry.isFile()) {
      const stat = fs.statSync(entryPath)
      files.push({
        path: path.relative(root, entryPath).split(path.sep).join('/'),
        bytes: stat.size,
        sha256: hashFile(entryPath),
      })
    }
  }
  return files.sort((left, right) => left.path.localeCompare(right.path))
}

function timeoutSignal(timeoutMs) {
  if (typeof AbortSignal?.timeout === 'function' && Number.isFinite(timeoutMs) && timeoutMs > 0) {
    return AbortSignal.timeout(timeoutMs)
  }
  return undefined
}

async function fetchAndVerifyUrl(fetchImpl, url, expectedSha256, timeoutMs) {
  const signal = timeoutSignal(timeoutMs)
  const response = signal ? await fetchImpl(url, { signal }) : await fetchImpl(url)
  if (!response?.ok) throw new Error(`HTTP ${response ? response.status : 'unknown'} for ${url}`)
  const buffer = Buffer.from(await response.arrayBuffer())
  if (expectedSha256) {
    const actual = hashBuffer(buffer)
    if (actual !== expectedSha256) {
      throw new Error(`Integrity mismatch for ${url}: expected ${expectedSha256}, got ${actual}`)
    }
  }
  return buffer
}

async function downloadRemote(fetchImpl, item, destination, options = {}) {
  const urls = [item.url, ...(Array.isArray(item.fallbackUrls) ? item.fallbackUrls : [])].filter(
    Boolean
  )
  if (urls.length === 0) throw new Error('No download URL provided')
  const maxAttempts =
    Number.isInteger(options.maxAttempts) && options.maxAttempts > 0
      ? options.maxAttempts
      : DEFAULT_MAX_ATTEMPTS
  const retryDelayMs =
    Number.isFinite(options.retryDelayMs) && options.retryDelayMs >= 0
      ? options.retryDelayMs
      : DEFAULT_RETRY_DELAY_MS
  const timeoutMs =
    Number.isFinite(options.timeoutMs) && options.timeoutMs > 0
      ? options.timeoutMs
      : DEFAULT_TIMEOUT_MS
  const expectedSha256 = item.sha256 ? String(item.sha256).trim().toLowerCase() : null

  const urlErrors = []
  for (const url of urls) {
    let lastError = null
    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      try {
        const buffer = await fetchAndVerifyUrl(fetchImpl, url, expectedSha256, timeoutMs)
        fs.mkdirSync(path.dirname(destination), { recursive: true })
        fs.writeFileSync(destination, buffer)
        return { url, attempts: attempt, bytes: buffer.length }
      } catch (error) {
        lastError = error
        if (error.message.startsWith('Integrity mismatch for ') || attempt >= maxAttempts) break
        if (retryDelayMs > 0)
          await new Promise((resolve) => setTimeout(resolve, retryDelayMs * attempt))
      }
    }
    if (lastError) urlErrors.push(lastError.message)
  }
  throw new Error(urlErrors.join('; ') || `Download failed for ${item.url}`)
}

async function publishVendorAssets({
  rootDir,
  localItems,
  remoteItems,
  requiredPaths = [],
  metadata = {},
  fetchImpl = globalThis.fetch,
  downloadOptions = {},
  logger = console,
}) {
  const serverDir = path.join(rootDir, 'server')
  const vendorDir = path.join(serverDir, 'vendor')
  const nonce = `${process.pid}-${crypto.randomBytes(6).toString('hex')}`
  const stageDir = path.join(serverDir, `vendor-stage-${nonce}`)
  const backupDir = path.join(serverDir, `vendor-backup-${nonce}`)

  for (const item of localItems) {
    if (!item.source || !fs.existsSync(item.source)) {
      throw new Error(`Required vendor source not found: ${item.sourceLabel || item.source}`)
    }
  }

  removePath(stageDir)
  removePath(backupDir)
  fs.mkdirSync(stageDir, { recursive: true })

  try {
    for (const item of localItems) {
      const destination = resolveDestination(stageDir, item.destination)
      copySource(item.source, destination)
      logger.log(`Copied vendor asset: ${item.destination}`)
    }

    for (const item of remoteItems) {
      try {
        const destination = resolveDestination(stageDir, item.destination)
        await downloadRemote(fetchImpl, item, destination, downloadOptions)
        logger.log(`Fetched vendor asset: ${item.destination}`)
      } catch (error) {
        if (item.required === false) {
          logger.warn(`Optional vendor asset unavailable: ${item.url}: ${error.message}`)
          continue
        }
        throw new Error(`Required vendor asset download failed: ${item.url}: ${error.message}`)
      }
    }

    for (const requiredPath of requiredPaths) {
      const stagedPath = resolveDestination(stageDir, requiredPath)
      if (!fs.existsSync(stagedPath)) {
        throw new Error(`Required staged vendor asset missing: ${requiredPath}`)
      }
    }

    const manifest = { schemaVersion: 1, ...metadata, files: collectFiles(stageDir) }
    fs.writeFileSync(
      path.join(stageDir, 'vendor-manifest.json'),
      `${JSON.stringify(manifest, null, 2)}\n`
    )

    if (fs.existsSync(vendorDir)) fs.renameSync(vendorDir, backupDir)
    try {
      fs.renameSync(stageDir, vendorDir)
    } catch (error) {
      if (fs.existsSync(backupDir) && !fs.existsSync(vendorDir)) {
        fs.renameSync(backupDir, vendorDir)
      }
      throw error
    }

    try {
      removePath(backupDir)
    } catch (error) {
      logger.warn(`Published vendor assets but could not remove backup: ${error.message}`)
    }
    return manifest
  } catch (error) {
    removePath(stageDir)
    if (fs.existsSync(backupDir) && !fs.existsSync(vendorDir)) {
      fs.renameSync(backupDir, vendorDir)
    } else if (fs.existsSync(backupDir)) {
      removePath(backupDir)
    }
    throw error
  }
}

module.exports = { collectFiles, downloadRemote, publishVendorAssets }
