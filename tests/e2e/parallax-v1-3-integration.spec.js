import { test } from '@playwright/test'
import {
  findChromiumExecutable,
  withTestPresentation,
} from './parallax-v1-3-integration-helpers.js'
import {
  runBrokenStepPathT24,
  runMalformedDslAndFallbacksT21,
  runNeuralNetModalT11,
} from './parallax-v1-3-integration-helpers-modal.js'
import {
  runMcpInvalidSlideT23,
  runMcpReadRoundtripT13,
} from './parallax-v1-3-integration-helpers-mcp.js'
import {
  runAspectWrapCheckT22,
  runSteppedPresentT31,
} from './parallax-v1-3-integration-helpers-present.js'
import { runThemePresetsT12 } from './parallax-v1-3-integration-helpers-themes.js'
import {
  runPdfPrintCheckT33,
  runZeroCdnOfflineExportT32,
} from './parallax-v1-3-integration-helpers-export.js'
import { runDeepLearningLectureT41 } from './parallax-v1-3-integration-helpers-scenario.js'

const fallbackExe = findChromiumExecutable()
test.use({
  video: 'off',
  ...(fallbackExe ? { launchOptions: { executablePath: fallbackExe } } : {}),
})

test.describe('Parallax v1.3 integration (Neural Network, Zero-CDN Themes, MCP)', () => {
  test('T1.1: Neural Network UI insert, templates, DSL edit, 4 views, PyTorch, and canvas sandbox', async ({
    page,
    request,
  }) => {
    await withTestPresentation(request, 'Parallax v1.3 T1.1 NeuralNet', (pres) =>
      runNeuralNetModalT11(page, request, pres.id)
    )
  })

  test('T1.2: Datum CAD and Latent Dark zero-CDN theme presets persist to Reveal present', async ({
    page,
    request,
  }) => {
    await withTestPresentation(request, 'Parallax v1.3 T1.2 Themes', (pres) =>
      runThemePresetsT12(page, request, pres.id)
    )
  })

  test('T1.3: MCP stdio exposes 34 tools and get_presentation returns unclipped slideId sources', async ({
    request,
  }) => {
    await withTestPresentation(request, 'Parallax v1.3 T1.3 MCP', (pres) =>
      runMcpReadRoundtripT13(request, pres.id)
    )
  })

  test('T2.1: malformed DSL, empty spec, and non-MLP Neurons fallback degrade cleanly', async ({
    page,
    request,
  }) => {
    await withTestPresentation(request, 'Parallax v1.3 T2.1 Malformed DSL', (pres) =>
      runMalformedDslAndFallbacksT21(page, pres.id)
    )
  })

  test('T2.2: Neural Network box aspect wrapping adapts wide vs square boxes and constrains Table', async ({
    page,
    request,
  }) => {
    await withTestPresentation(request, 'Parallax v1.3 T2.2 Aspect Wrapping', (pres) =>
      runAspectWrapCheckT22(page, request, pres.id)
    )
  })

  test('T2.3: MCP get_presentation returns SLIDE_NOT_FOUND for invalid slideId without crashing', async ({
    request,
  }) => {
    await withTestPresentation(request, 'Parallax v1.3 T2.3 Invalid SlideId', (pres) =>
      runMcpInvalidSlideT23(pres.id)
    )
  })

  test('T2.4: broken step paths flag warning in Steps tab and present cleanly without errors', async ({
    page,
    request,
  }) => {
    await withTestPresentation(request, 'Parallax v1.3 T2.4 Broken Steps', (pres) =>
      runBrokenStepPathT24(page, request, pres.id)
    )
  })

  test('T3.1: stepped Neural Network advances via data-html-step and window.navslides.onStep', async ({
    page,
    request,
  }) => {
    await withTestPresentation(request, 'Parallax v1.3 T3.1 Stepped Present', (pres) =>
      runSteppedPresentT31(page, request, pres.id)
    )
  })

  test('T3.2: zero-CDN offline HTML export runs stepped Neural Network via file:// with network blocked', async ({
    browser,
    page,
    request,
  }, testInfo) => {
    await withTestPresentation(request, 'Parallax v1.3 T3.2 Offline HTML', (pres) =>
      runZeroCdnOfflineExportT32(browser, page, request, pres.id, testInfo)
    )
  })

  test('T3.3: Neural Network renders cleanly in Export PDF popup and Reveal print-pdf route', async ({
    page,
    request,
  }) => {
    await withTestPresentation(request, 'Parallax v1.3 T3.3 Print PDF', (pres) =>
      runPdfPrintCheckT33(page, request, pres.id)
    )
  })

  test('T4.1: 3-slide Deep Learning lecture with Latent theme, stepped LeNet-5, Transformer, and notes', async ({
    browser,
    page,
    request,
  }, testInfo) => {
    test.setTimeout(60000)
    await withTestPresentation(request, 'Parallax v1.3 T4.1 Deep Learning Lecture', (pres) =>
      runDeepLearningLectureT41(browser, page, request, pres.id, testInfo)
    )
  })
})
