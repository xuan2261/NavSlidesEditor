const crypto = require('node:crypto')

const BLOCKED_SCHEME_PATTERNS = ['ws://*/*', 'wss://*/*', 'file://*/*', 'ftp://*/*']

function createRasterSession({ session, net, vendorHelpers, baseUrl, html }) {
  const ses = session.fromPartition(`navslides-raster-${crypto.randomUUID()}`, { cache: false })
  ses.setPermissionRequestHandler((_webContents, _permission, callback) => callback(false))
  ses.setPermissionCheckHandler(() => false)

  const normalizedBaseUrl = vendorHelpers.normalizeBaseUrl(baseUrl)
  const entryUrl = normalizedBaseUrl
    ? `${normalizedBaseUrl}/__navslides-raster-${crypto.randomUUID()}__`
    : `${vendorHelpers.RASTER_ORIGIN}/`

  ses.webRequest.onBeforeRequest({ urls: BLOCKED_SCHEME_PATTERNS }, (_details, callback) =>
    callback({ cancel: true })
  )

  let entryServed = false
  const handleProtocolRequest = async (request) => {
    const method = String(request?.method || 'GET').toUpperCase()
    if (method === 'GET' && request?.url === entryUrl && !entryServed) {
      entryServed = true
      return new Response(String(html ?? ''), {
        status: 200,
        headers: { 'content-type': 'text/html; charset=utf-8' },
      })
    }

    const asset = await vendorHelpers.resolveVendorAsset(request?.url)
    if (asset.kind === 'hit') {
      return new Response(asset.body, {
        status: 200,
        headers: {
          'content-type': asset.contentType,
          'access-control-allow-origin': '*',
        },
      })
    }
    if (asset.kind === 'blocked' || asset.kind === 'missing') {
      return Response.error()
    }

    if (
      ['GET', 'HEAD'].includes(method) &&
      vendorHelpers.canPassThroughRequest(request?.url, normalizedBaseUrl)
    ) {
      return net.fetch(request, { bypassCustomProtocolHandlers: true, redirect: 'error' })
    }

    return Response.error()
  }

  ses.protocol.handle('http', handleProtocolRequest)
  ses.protocol.handle('https', handleProtocolRequest)

  let disposePromise = null
  const dispose = () => {
    if (disposePromise) return disposePromise
    disposePromise = (async () => {
      const steps = [
        () => ses.protocol?.unhandle?.('http'),
        () => ses.protocol?.unhandle?.('https'),
        () => ses.webRequest?.onBeforeRequest?.(null),
        () => ses.clearStorageData?.(),
        () => ses.closeAllConnections?.(),
      ]
      for (const step of steps) {
        try {
          await step()
        } catch {
          // Best-effort cleanup of ephemeral raster partition.
        }
      }
    })()
    return disposePromise
  }

  return { session: ses, entryUrl, dispose }
}

module.exports = { createRasterSession }
