const { finalizeSemanticProjectionAsync } = require('./semantic-finalize')

/**
 * Run semantic finalization cooperatively on the main thread so the returned
 * `pptxSemantic` retains its private `certifiedImmutableDocuments` and
 * `immutableCloneRoots` WeakSet memberships (avoiding redundant 19s+ main-thread
 * re-normalization and duplicate worker-isolate RSS overhead during commit).
 */
async function runFinalizeSemanticProjection(payload, { maybeYield, signal } = {}) {
  const result = await finalizeSemanticProjectionAsync(payload, { maybeYield, signal })
  const mergedStyles = Object.isFrozen(payload.document.styles)
    ? { ...payload.document.styles, ...result.addedStyles }
    : payload.document.styles
  return { presentation: result.presentation, mergedStyles }
}

module.exports = { runFinalizeSemanticProjection }
