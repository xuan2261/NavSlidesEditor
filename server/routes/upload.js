const express = require('express')
const multer = require('multer')
const path = require('path')
const fs = require('fs').promises
const crypto = require('crypto')
const uuidv4 = () => require('node:crypto').randomUUID()
const { UPLOADS_DIR, withUploadHashes } = require('../services/storage')
const { inspectPictureUpload } = require('../services/pptx-import/picture-replacement-validation')

async function computeFileHash(filePath) {
  const buffer = await fs.readFile(filePath)
  return crypto.createHash('sha256').update(buffer).digest('hex')
}

const ALLOWED_UPLOAD_EXTENSIONS = new Set([
  '.jpg',
  '.jpeg',
  '.png',
  '.gif',
  '.webp',
  '.svg',
  '.bmp',
  '.ico',
  '.mp4',
  '.webm',
  '.ogg',
  '.ogv',
  '.mov',
  '.avi',
  '.mp3',
  '.wav',
  '.flac',
  '.aac',
  '.m4a',
  '.pdf',
  '.vtt',
])

// Allowed MIME prefixes for magic-byte validation
const ALLOWED_MIME_PREFIXES = ['image/', 'video/', 'audio/', 'application/pdf', 'application/ogg']
const SAFE_PRESENTATION_ID_RE = /^[a-zA-Z0-9_-]{1,200}$/
const FORBIDDEN_PRESENTATION_IDS = new Set(['__proto__', 'constructor', 'prototype'])

function parsePresentationId(raw) {
  if (raw === undefined || raw === '') return 'global'
  if (
    typeof raw !== 'string' ||
    FORBIDDEN_PRESENTATION_IDS.has(raw) ||
    !SAFE_PRESENTATION_ID_RE.test(raw)
  ) {
    return null
  }
  return raw
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOADS_DIR),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase()
    cb(null, `${uuidv4()}${ext}`)
  },
})

const upload = multer({
  storage,
  limits: { fileSize: 100 * 1024 * 1024 }, // 100MB
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase()
    if (!ALLOWED_UPLOAD_EXTENSIONS.has(ext)) {
      return cb(new Error(`File type ${ext} not allowed`), false)
    }
    cb(null, true)
  },
})

const router = express.Router()

// POST /api/upload — with MIME magic-byte verification
router.post('/', upload.single('file'), async (req, res, next) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' })

  try {
    const presentationId = parsePresentationId(req.body.presentationId)
    if (!presentationId) {
      await fs.unlink(req.file.path).catch(() => {})
      return res.status(400).json({ error: 'Invalid presentationId' })
    }

    const isPictureReplacement = req.body.purpose === 'picture-replacement'
    let pictureReceipt
    if (isPictureReplacement) {
      try {
        pictureReceipt = await inspectPictureUpload(
          req.file.path,
          req.body.presentationId,
          req.file.filename
        )
      } catch {
        await fs.unlink(req.file.path).catch(() => {})
        return res
          .status(400)
          .json({ error: 'Invalid picture replacement upload', code: 'invalid-picture-upload' })
      }
    }
    const ext = path.extname(req.file.path).toLowerCase()
    const isCaption = ext === '.vtt'
    const isTextFormat = ext === '.svg' || isCaption
    if (isCaption) {
      try {
        if (!['text/vtt', 'text/plain'].includes(req.file.mimetype)) {
          throw new Error('Caption MIME type must be text/vtt or text/plain')
        }
        const bytes = await fs.readFile(req.file.path)
        const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
        if (text.includes('\0') || !/^WEBVTT(?:[ \t][^\r\n]*)?(?:\r\n|\n|\r|$)/.test(text)) {
          throw new Error('Caption content must be UTF-8 WebVTT')
        }
      } catch (error) {
        await fs.unlink(req.file.path).catch(() => {})
        return res.status(400).json({ error: error.message, code: 'invalid-vtt' })
      }
    }

    // Verify actual file content matches claimed type via magic bytes
    let detected
    try {
      const { fileTypeFromFile } = await import('file-type')
      detected = await fileTypeFromFile(req.file.path)
    } catch {
      if (!isTextFormat) {
        await fs.unlink(req.file.path).catch(() => {})
        return res.status(400).json({ error: 'Unable to verify file content type' })
      }
    }
    if (
      (!detected && !isTextFormat) ||
      (detected &&
        !(isCaption && detected.mime === 'text/vtt') &&
        !ALLOWED_MIME_PREFIXES.some((p) => detected.mime.startsWith(p)))
    ) {
      // Delete the uploaded file — MIME doesn't match allowed types
      await fs.unlink(req.file.path).catch(() => {})
      return res.status(400).json({
        error: detected
          ? `File type ${detected.mime} not allowed`
          : `File content does not match ${ext}`,
      })
    }

    if (ext === '.svg') {
      try {
        const { sanitizeSvgFile } = require('../services/svg-upload-sanitizer')
        const sanitized = await sanitizeSvgFile(req.file.path)
        await fs.writeFile(req.file.path, sanitized)
      } catch (error) {
        await fs.unlink(req.file.path).catch(() => {})
        const code = ['invalid-svg', 'unsafe-svg', 'svg-too-large'].includes(error?.code)
          ? error.code
          : 'invalid-svg'
        const message = code === error?.code ? error.message : 'File content is not valid SVG'
        return res.status(400).json({ error: message, code })
      }
    }

    // SHA-256 deduplication
    const fileHash = await computeFileHash(req.file.path)
    let result
    try {
      result = await withUploadHashes(async (hashes) => {
        const presHashes = Object.hasOwn(hashes, presentationId) ? hashes[presentationId] : {}

        if (Object.hasOwn(presHashes, fileHash)) {
          const existingFilename = presHashes[fileHash].filename
          const existingPath = path.join(UPLOADS_DIR, existingFilename)
          try {
            await fs.access(existingPath)
            if (isPictureReplacement) {
              const existing = await inspectPictureUpload(
                existingPath,
                presentationId,
                existingFilename
              )
              if (existing.sha256 !== fileHash) throw new Error('Picture upload bytes changed')
              pictureReceipt = existing
            }
            await fs.unlink(req.file.path).catch(() => {})
            return {
              url: `/uploads/${existingFilename}`,
              deduped: true,
              ...(isPictureReplacement ? { pictureReplacement: pictureReceipt } : {}),
            }
          } catch (error) {
            if (isPictureReplacement && error.code !== 'ENOENT') throw error
            // Existing file was deleted — fall through to store new file
            delete presHashes[fileHash]
          }
        }

        const stats = await fs.stat(req.file.path)
        presHashes[fileHash] = {
          filename: req.file.filename,
          originalName: req.file.originalname,
          size: stats.size,
          mimeType: req.file.mimetype,
          uploadedAt: new Date().toISOString(),
        }
        hashes[presentationId] = presHashes
        return {
          url: `/uploads/${req.file.filename}`,
          deduped: false,
          ...(isPictureReplacement ? { pictureReplacement: pictureReceipt } : {}),
        }
      })
    } catch (error) {
      await fs.unlink(req.file.path).catch(() => {})
      if (!isPictureReplacement) return next(error)
      return res
        .status(400)
        .json({ error: 'Invalid picture replacement upload', code: 'invalid-picture-upload' })
    }

    return res.json(result)
  } catch (error) {
    await fs.unlink(req.file.path).catch(() => {})
    return next(error)
  }
})

module.exports = router
