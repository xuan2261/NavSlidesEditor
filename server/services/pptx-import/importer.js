const { UPLOADS_DIR } = require('../storage')
const { FAILURE_TYPES } = require('./constants')
const { PptxImportError, sanitizeDiagnostic } = require('./diagnostics')
const { mapPptxOutput } = require('./mapper')
const { loadPptxArchive } = require('./pptx-guards')
const { runParserWorker } = require('./worker-runner')
const { buildOoxmlSceneGraph, reconcileSceneGraph } = require('./ooxml-scene-graph')
const { resolveSceneGraphStrictPolicy } = require('./ooxml-scene-graph/strict-policy')
const { assertPresentationAcceptance } = require('./acceptance-criteria')
const { createMediaBudget } = require('./resource-budgets')
const { runShadowReconciliation } = require('./reconciliation')
const { buildImportSourceMap } = require('./source-map')
const { createBoundedWarnings } = require('./warning-budget')
const { projectSemanticImport } = require('./semantic-projector')

const SEMANTIC_FAIL_CLOSED_MESSAGE_RE =
  /missing\/ambiguous image relationship|external|budget|malformed xml|hash\/budget mismatch|hash mismatch|changed source hash|changed blip image hash|source hash changed|unsafe .*target/i

function canFallbackFromSemanticError(err, options) {
  if (options.allowMappedFallbackOnSemanticUnimplemented !== true) return false
  if (options.signal?.aborted || err?.name === 'AbortError' || err?.code === 'ABORT_ERR') {
    return false
  }
  if (err?.status === 413) return false
  const codeOrType = String(err?.code || err?.type || '')
  if (/^(?:zip|xml)-/i.test(codeOrType)) return false
  const message = String(err?.message || '')
  if (SEMANTIC_FAIL_CLOSED_MESSAGE_RE.test(message)) return false
  return (
    err?.code === 'PPTX_SEMANTIC_ADMISSION_FAILED' ||
    err?.code === 'PPTX_SEMANTIC_CHART_FAILED' ||
    /^Ambiguous native source identity(?::|$)/i.test(message)
  )
}

function finiteSceneStats(mappedStats) {
  return Object.fromEntries(
    ['sceneGraphMappedNodes', 'sceneGraphUnmapped']
      .filter((key) => Number.isFinite(mappedStats[key]))
      .map((key) => [key, mappedStats[key]])
  )
}

function buildImportStats({
  mappedStats = {},
  parsed = {},
  startedAt = Date.now(),
  now = Date.now(),
}) {
  return {
    parser: 'pptxtojson',
    packageVersion: parsed.packageVersion,
    slideCount: mappedStats.slideCount,
    textCount: mappedStats.textCount,
    imageCount: mappedStats.imageCount,
    shapeCount: mappedStats.shapeCount,
    tableCount: mappedStats.tableCount,
    chartCount: mappedStats.chartCount || 0,
    diagramCount: mappedStats.diagramCount || 0,
    nativeChartCount: mappedStats.nativeChartCount || 0,
    nativeSmartArtCount: mappedStats.nativeSmartArtCount || 0,
    nativeChartImportedCount: mappedStats.nativeChartImportedCount || 0,
    nativeSmartArtImportedCount: mappedStats.nativeSmartArtImportedCount || 0,
    nativeObjectCoverage: mappedStats.nativeObjectCoverage,
    ooxml: mappedStats.ooxml,
    placeholderCount: mappedStats.placeholderCount,
    ...finiteSceneStats(mappedStats),
    durationMs: now - startedAt,
  }
}

async function importPptxFile(filePath, options = {}) {
  const started = Date.now()
  const originalName = options.originalName || filePath
  const strictPolicy = resolveSceneGraphStrictPolicy(options)
  const parsed = await runParserWorker(filePath, {
    ...(options.workerOptions || {}),
    onProgress: options.onProgress,
    signal: options.signal,
    originalName,
  })

  if (!parsed.ok) {
    throw new PptxImportError(parsed.error?.message || 'PPTX parse failed', {
      status: parsed.error?.status || 422,
      type: parsed.error?.type || FAILURE_TYPES.parseFailed,
    })
  }

  options.signal?.throwIfAborted?.()
  const packageInfo = {
    ...parsed.packageInfo,
    zip: await loadPptxArchive(filePath, { signal: options.signal }),
  }
  options.signal?.throwIfAborted?.()
  // Scene graph is inventory truth (Phase 03); mapper still uses pptxtojson payloads.
  let sceneGraph = null
  try {
    options.onProgress?.({
      stage: 'scene-graph',
      percent: 70,
      message: 'Building OOXML scene graph',
    })
    sceneGraph = await buildOoxmlSceneGraph(packageInfo.zip)
  } catch (err) {
    // Non-fatal unless strict later — surface diagnostic
    sceneGraph = { error: sanitizeDiagnostic(err), stats: { nodeCount: 0 } }
  }

  options.signal?.throwIfAborted?.()
  const mediaBudget = options.mediaBudget || createMediaBudget(options.maxAggregateMediaBytes)
  const mapped = await mapPptxOutput({
    output: parsed.output,
    zip: packageInfo.zip,
    originalName,
    uploadsDir: options.uploadsDir || UPLOADS_DIR,
    onProgress: options.onProgress,
    signal: options.signal,
    mediaBudget,
    mediaTransaction: options.mediaTransaction,
    sceneGraph: sceneGraph && !sceneGraph.error ? sceneGraph : null,
    strict: strictPolicy.strict,
  })

  let sceneWarnings = []
  if (sceneGraph && !sceneGraph.error) {
    try {
      const reconciliation = reconcileSceneGraph(sceneGraph, mapped.presentation, {
        strictCountGate: strictPolicy.strictCountGate,
        strictNodeGate: strictPolicy.strictNodeGate,
      })
      sceneWarnings = reconciliation.warnings || []
      if (mapped.stats) {
        mapped.stats.sceneGraphMappedNodes = reconciliation.mappedNodeIds?.length || 0
        mapped.stats.sceneGraphUnmapped = reconciliation.unmapped?.length || 0
      }
    } catch (err) {
      if (
        err?.code === 'scene-graph-unmapped' ||
        /PPTX_SLA_STRICT_COUNT|PPTX_SLA_STRICT_NODES/.test(err?.message || '')
      ) {
        throw new PptxImportError(err.message, {
          status: 422,
          type: FAILURE_TYPES.importFailed,
        })
      }
      throw err
    }
  }

  if (strictPolicy.strict) {
    try {
      assertPresentationAcceptance(mapped.presentation, undefined, parsed.output, {
        strictPrimitives:
          process.env.PPTX_SLA_STRICT_PRIMITIVES === '1' || options.strictPrimitives === true,
      })
    } catch (err) {
      throw new PptxImportError(err.message || 'PPTX acceptance failed', {
        status: 422,
        type: FAILURE_TYPES.schemaUnusable,
      })
    }
  }

  let shadowReconciliation = null
  if (options.shadowReconciliation?.enabled === true) {
    const shadowResult = await runShadowReconciliation({
      ...options.shadowReconciliation,
      enabled: true,
      nativeProjection: mapped.presentation,
      sceneGraph: sceneGraph && !sceneGraph.error ? sceneGraph : null,
      signal: options.signal,
    })
    shadowReconciliation = shadowResult.shadow
  }

  let semanticProjection = null
  let semanticFallbackWarning = null
  if (options.semanticImport === true) {
    try {
      semanticProjection = await projectSemanticImport({
        zip: packageInfo.zip,
        presentation: mapped.presentation,
        uploadsDir: options.uploadsDir || UPLOADS_DIR,
        signal: options.signal,
        mediaBudget,
        mediaTransaction: options.mediaTransaction,
        adapters: options.semanticAdapters,
        geometryInheritance: options.geometryInheritance === true,
      })
      mapped.presentation = semanticProjection.presentation
    } catch (err) {
      if (!canFallbackFromSemanticError(err, options)) throw err
      semanticFallbackWarning = {
        type: 'semantic-projection-fallback',
        code: err?.code || err?.type || 'PPTX_SEMANTIC_ADMISSION_FAILED',
        message: sanitizeDiagnostic(err),
      }
    }
  }
  const stats = buildImportStats({ mappedStats: mapped.stats, parsed, startedAt: started })
  const sourceMap = await buildImportSourceMap(
    mapped.presentation,
    sceneGraph && !sceneGraph.error ? sceneGraph : null,
    packageInfo.zip,
    options.sourceMapIdentity || {}
  )
  if (sceneGraph?.stats) stats.sceneGraph = sceneGraph.stats
  stats.primitivePlaceholderCount = (mapped.presentation?.slides || []).reduce((sum, slide) => {
    return sum + (slide.elements || []).filter((el) => el?.importPlaceholderType).length
  }, 0)

  const mapOmitted = Number(mapped.warnings?.omittedCount) || 0
  const combinedWarnings = createBoundedWarnings()
  for (const warning of mapped.warnings || []) {
    if (semanticProjection && warning.type === 'native-layout-flattened') continue
    combinedWarnings.push(warning)
  }
  for (const warning of sceneWarnings || []) combinedWarnings.push(warning)
  for (const warning of semanticProjection?.warnings || []) combinedWarnings.push(warning)
  if (semanticFallbackWarning) combinedWarnings.push(semanticFallbackWarning)
  const accumulateOmittedCount =
    mapOmitted +
    (Number(semanticProjection?.warnings?.omittedCount) || 0) +
    (Number(combinedWarnings.omittedCount) || 0)

  return {
    ...mapped,
    sourceMap,
    ...(semanticProjection
      ? {
          semanticAdmission: semanticProjection.admission,
          semanticInventory: semanticProjection.inventory,
          trustedSemanticImportMetadata: semanticProjection.trustedSemanticImportMetadata,
        }
      : {}),
    stats,
    sceneGraph: sceneGraph?.stats
      ? { stats: sceneGraph.stats, slideCount: sceneGraph.slides?.length }
      : sceneGraph,
    shadowReconciliation,
    warnings: combinedWarnings,
    accumulateOmittedCount,
  }
}

module.exports = {
  buildImportStats,
  canFallbackFromSemanticError,
  importPptxFile,
}
