let activeProvider = null

function setRasterProvider(provider) {
  if (provider === null) {
    activeProvider = null
    return null
  }
  if (
    !provider ||
    typeof provider.captureElements !== 'function' ||
    typeof provider.captureBackground !== 'function'
  ) {
    throw new TypeError(
      'Raster provider must be null or implement captureElements() and captureBackground()'
    )
  }
  activeProvider = provider
  return activeProvider
}

function getRasterProvider() {
  return activeProvider
}

function resetRasterProvider() {
  activeProvider = null
}

function loadPlaywrightChromium() {
  try {
    const playwright = require('playwright')
    if (!playwright?.chromium) throw new Error('Playwright module does not export chromium')
    return playwright.chromium
  } catch (error) {
    throw new Error(
      'Playwright is not installed for PPTX rasterization. Run "npx playwright install chromium" or provide a desktop raster provider.',
      { cause: error }
    )
  }
}

module.exports = {
  getRasterProvider,
  loadPlaywrightChromium,
  resetRasterProvider,
  setRasterProvider,
}
