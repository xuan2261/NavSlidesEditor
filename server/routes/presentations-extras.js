const express = require('express')
const fs = require('fs-extra')
const path = require('path')
const {
  generateRevealHTML,
  normalizePresentationNotes,
  normalizePresentationGames,
  cleanLang,
} = require('revealjs-shared')
const {
  readPresentations,
  withTemplates,
  withUploadHashes,
  UPLOADS_DIR,
} = require('../services/storage')
const { validate } = require('../middleware/validate')
const { saveAsTemplateSchema } = require('../middleware/schemas')
const {
  normalizePptxImportedPresentationForRead,
} = require('../services/presentation-normalization')
const { findServeablePresentation } = require('../services/presentation-finder')
const liveRooms = require('../services/live-rooms')
const { bootstrapPresenterGames } = require('../services/presenter-game-bootstrap')
const { sanitizeClientEditableData } = require('../services/pptx-import/authority-sanitizer')
const { toPresentationEditorDto } = require('../services/pptx-import/package-store/dto')
// Namespace import: tests monkey-patch members of this module then re-require
// the router, so call sites must resolve through the module object.
const packageLifecycle = require('../services/package-lifecycle-integration')
const { readAuthoritativePresentation } = require('../services/package-backed-presentation-read')
const { getServingBaseUrl } = require('../utils/serving-origin')
const { resolveUploadFilePath, unlinkUploadFile } = require('../utils/safe-upload-path')
const {
  prepareSemanticOutputResources,
  assertSemanticOutputArtifact,
} = require('../services/pptx-import/semantic-output-resources')
const {
  uuidv4,
  isCurrentPresenterBootstrap,
  readPresentablePresentation,
  getUploadMimeType,
  collectPresentationUploadRefs,
  readUploadHashes,
} = require('./presentations-helpers')

const router = express.Router()

// POST /api/presentations/:id/present/game-bootstrap
router.post('/:id/present/game-bootstrap', async (req, res) => {
  res.set('Cache-Control', 'no-store')
  try {
    const { roomCode, presenterToken, hostCapabilities } = req.body || {}
    if (!roomCode || !presenterToken) {
      return res.status(400).json({ error: 'roomCode and presenterToken are required' })
    }

    const room = liveRooms.getRoomState(roomCode)
    if (!room) return res.status(404).json({ error: 'live-room-not-found' })
    if (!liveRooms.isValidPresenterToken(room, presenterToken)) {
      return res.status(403).json({ error: 'invalid-presenter-token' })
    }
    if (
      !room.presenterId ||
      room.presenterConnected !== true ||
      room.presentationId !== req.params.id
    ) {
      return res.status(409).json({ error: 'presenter-deck-not-ready' })
    }

    const expectedBootstrap = {
      room,
      presenterId: room.presenterId,
      presenterToken,
      presentationId: req.params.id,
      presentationGeneration: room.presentationGeneration,
    }
    const presentation = await readPresentablePresentation(req.params.id)
    const currentRoom = liveRooms.getRoomState(roomCode)
    if (!isCurrentPresenterBootstrap(expectedBootstrap, currentRoom)) {
      return res.status(409).json({ error: 'presenter-deck-not-ready' })
    }
    if (!presentation) return res.status(404).json({ error: 'presentation-not-found' })
    const normalized = normalizePptxImportedPresentationForRead(
      normalizePresentationNotes(presentation)
    )
    const bootstrap = bootstrapPresenterGames(normalized, hostCapabilities, {
      presentationId: req.params.id,
      liveRoomCode: roomCode,
      presentationGeneration: expectedBootstrap.presentationGeneration,
      allocationScope: currentRoom,
    })
    if (!bootstrap.ok) {
      const status =
        bootstrap.error === 'invalid-game-config'
          ? 400
          : ['game-room-conflict', 'host-capability-required'].includes(bootstrap.error)
            ? 409
            : 503
      return res.status(status).json({
        error: bootstrap.error,
        ...(bootstrap.message ? { message: bootstrap.message.slice(0, 2000) } : {}),
        ...(Array.isArray(bootstrap.errors)
          ? {
              errors: bootstrap.errors.slice(0, 20).map(({ path, message }) => ({ path, message })),
            }
          : {}),
        ...(bootstrap.gameId ? { gameId: bootstrap.gameId } : {}),
        ...(bootstrap.gameIds ? { gameIds: bootstrap.gameIds } : {}),
      })
    }
    return res.json({
      presentationId: req.params.id,
      presentationGeneration: expectedBootstrap.presentationGeneration,
      presentationRevision: normalized.updatedAt || '',
      allocationGeneration: bootstrap.allocationGeneration,
      sessionChanged: bootstrap.sessionChanged,
      games: bootstrap.games,
    })
  } catch (err) {
    return res.status(500).json({ error: err.message })
  }
})

// GET /api/presentations/:id/present
router.get('/:id/present', async (req, res) => {
  try {
    // Serve-guard for user decks (trashed decks must not present); templates and
    // built-ins are never trashed, so they stay as a fallback.
    let presentation = await readPresentablePresentation(req.params.id)
    if (!presentation) return res.status(404).json({ error: 'Not found' })
    const semanticOutputResources = await prepareSemanticOutputResources(presentation)
    presentation = normalizePptxImportedPresentationForRead(presentation)
    let html = generateRevealHTML(normalizePresentationNotes(presentation), {
      baseUrl: getServingBaseUrl(req),
      educationView: req.query.live ? 'audience' : 'local',
      semanticOutputResources,
      lang: cleanLang(req.query.lang),
      keepSourceNotes: req.query.keepSourceNotes === 'true',
    })
    if (req.query.preview === 'true') {
      html = html.replace(
        '</head>',
        '<style>.reveal .controls, .reveal .progress, .reveal .slide-number, .reveal .navigate-left, .reveal .navigate-right, .reveal .navigate-up, .reveal .navigate-down { display: none !important; pointer-events: none !important; }</style></head>'
      )
      html = html.replace(
        'var revealConfig = {',
        'var revealConfig = { controls: false, progress: false, keyboard: false,'
      )
    }
    res.setHeader('Content-Type', 'text/html')
    res.send(assertSemanticOutputArtifact(html, semanticOutputResources))
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message, code: err.code, issues: err.issues })
  }
})

// POST /api/presentations/:id/save-as-template
router.post('/:id/save-as-template', validate(saveAsTemplateSchema), async (req, res) => {
  let templateOwner
  let retentionAttempted = false
  let templatePublished = false
  try {
    const resolved = await readAuthoritativePresentation(req.params.id)
    if (!resolved) return res.status(404).json({ error: 'Not found' })
    const pres = resolved.presentation
    if (pres.pptxAggregateHead?.pendingJournalHash !== undefined) {
      throw Object.assign(new Error('Cannot save a pending package projection as a template'), {
        code: 'PACKAGE_PENDING_PROJECTION',
        status: 409,
      })
    }
    const now = new Date().toISOString()
    const sanitized = sanitizeClientEditableData(JSON.parse(JSON.stringify(pres)))
    if (Object.hasOwn(pres, 'pptxSlideSize')) {
      sanitized.pptxSlideSize = JSON.parse(JSON.stringify(pres.pptxSlideSize))
    }
    const restoreSlideSources = (sourceSlides, targetSlides) => {
      for (const [index, slide] of sourceSlides.entries()) {
        const target = targetSlides[index]
        if (!target) continue
        if (Object.hasOwn(slide, 'pptxSlideSource')) {
          target.pptxSlideSource = JSON.parse(JSON.stringify(slide.pptxSlideSource))
        }
        if (Array.isArray(slide.children) && Array.isArray(target.children)) {
          restoreSlideSources(slide.children, target.children)
        }
      }
    }
    restoreSlideSources(pres.slides, sanitized.slides)
    const template = normalizePresentationGames(
      normalizePresentationNotes({
        ...sanitized,
        id: uuidv4(),
        title: (req.body.title || pres.title || 'Untitled') + ' (template)',
        isTemplate: true,
        createdAt: now,
        updatedAt: now,
      })
    )
    templateOwner = { ownerType: 'template', ownerId: template.id }
    retentionAttempted = true
    const retainedHead = await packageLifecycle.retainPackageHead(templateOwner, pres.id, {
      ...(pres.pptxAggregateHead ? { expectedHead: pres.pptxAggregateHead } : {}),
    })
    if (pres.pptxAggregateHead && !retainedHead) {
      throw Object.assign(new Error('Package-backed presentation head is unavailable'), {
        code: 'PRESENTATION_PACKAGE_HEAD_UNAVAILABLE',
        status: 409,
      })
    }
    if (retainedHead) template.pptxAggregateHead = retainedHead
    await withTemplates((templates) => {
      templates.push(template)
    })
    templatePublished = true
    res.status(201).json(toPresentationEditorDto(template))
  } catch (err) {
    let responseError = err
    if (retentionAttempted && templateOwner && !templatePublished) {
      try {
        await packageLifecycle.releasePackageOwnerWithRetry(templateOwner)
      } catch (rollbackError) {
        responseError = Object.assign(
          new AggregateError(
            [err, rollbackError],
            'Template creation and package retention rollback failed'
          ),
          {
            code: 'PACKAGE_LIFECYCLE_ROLLBACK_FAILED',
            status: 503,
          }
        )
      }
    }
    res.status(responseError.status || 500).json({
      error: responseError.message,
      code: responseError.code,
    })
  }
})

// GET /api/presentations/:id/uploads — list uploaded files for a presentation
router.get('/:id/uploads', async (req, res) => {
  try {
    if (!fs.existsSync(UPLOADS_DIR)) return res.json([])

    const [presentation, allHashes] = await Promise.all([
      findServeablePresentation(req.params.id, { normalize: false }),
      readUploadHashes(),
    ])
    if (!presentation) return res.status(404).json({ error: 'Not found' })

    const presHashes = allHashes[req.params.id] || {}
    const referencedFiles = collectPresentationUploadRefs(presentation)
    const byFilename = new Map()

    for (const [hash, info] of Object.entries(presHashes)) {
      if (info?.filename) byFilename.set(info.filename, { ...info, hash })
    }
    for (const filename of referencedFiles) {
      if (!byFilename.has(filename)) byFilename.set(filename, { filename, hash: null })
    }

    const files = []
    for (const info of byFilename.values()) {
      const safeFilename = path.basename(info.filename)
      const filePath = path.join(UPLOADS_DIR, safeFilename)
      try {
        const stats = await fs.stat(filePath)
        files.push({
          filename: safeFilename,
          originalName: info.originalName || safeFilename,
          url: `/uploads/${safeFilename}`,
          size: stats.size,
          type: info.mimeType || getUploadMimeType(safeFilename),
          uploadedAt: stats.mtime,
          hash: info.hash,
          referenced: referencedFiles.has(safeFilename),
        })
      } catch {
        // File was deleted from disk but still in hash index
      }
    }

    res.json(files)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// DELETE /api/presentations/:id/uploads/:filename — remove an uploaded file and hash entry
router.delete('/:id/uploads/:filename', async (req, res) => {
  try {
    const safeFilename = req.params.filename
    if (!resolveUploadFilePath(UPLOADS_DIR, safeFilename)) {
      return res.status(400).json({ error: 'Invalid filename' })
    }

    const presentations = await readPresentations()
    const presentation = presentations.find((p) => p.id === req.params.id)
    if (!presentation) return res.status(404).json({ error: 'Not found' })

    const removal = await unlinkUploadFile(UPLOADS_DIR, safeFilename)
    if (!removal.ok) {
      return res.status(400).json({ error: 'Invalid filename' })
    }

    await withUploadHashes(async (hashes) => {
      const presHashes = Object.hasOwn(hashes, req.params.id) ? hashes[req.params.id] : {}
      for (const [hash, info] of Object.entries(presHashes)) {
        if (info?.filename === safeFilename) delete presHashes[hash]
      }
      hashes[req.params.id] = presHashes
    })

    res.json({ deleted: true })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

module.exports = router
