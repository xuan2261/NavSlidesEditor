const fs = require('fs-extra')
const path = require('path')

const SAFE_UPLOAD_FILENAME_RE = /^[a-zA-Z0-9._-]+$/

function isSafeUploadFilename(name) {
  return (
    typeof name === 'string' &&
    name.length > 0 &&
    name !== '.' &&
    name !== '..' &&
    SAFE_UPLOAD_FILENAME_RE.test(name) &&
    path.basename(name) === name
  )
}

function resolveUploadFilePath(uploadsDir, filename) {
  if (!isSafeUploadFilename(filename)) return null
  const root = path.resolve(uploadsDir)
  const resolved = path.resolve(root, filename)
  if (!resolved.startsWith(root + path.sep)) return null
  return resolved
}

async function unlinkUploadFile(uploadsDir, filename) {
  const resolved = resolveUploadFilePath(uploadsDir, filename)
  if (!resolved) return { ok: false, reason: 'invalid' }
  try {
    const stat = await fs.lstat(resolved)
    if (!stat.isFile()) return { ok: false, reason: 'not-file' }
    await fs.unlink(resolved)
    return { ok: true, deleted: true }
  } catch (err) {
    if (err?.code === 'ENOENT') return { ok: true, deleted: false }
    throw err
  }
}

module.exports = {
  isSafeUploadFilename,
  resolveUploadFilePath,
  unlinkUploadFile,
}
