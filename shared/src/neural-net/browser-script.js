const { TEMPLATES } = require('./templates.js')
const { M1A_FACTORIES } = require('./runtime-factories-m1a.js')
const { createDrillMath } = require('./drill-math.js')
const { createDrillValuesBudget } = require('./drill-values-budget.js')
const { createDrillValuesOps } = require('./drill-values-ops.js')
const { createDrillValues } = require('./drill-values.js')
const { createDrillOps } = require('./drill-ops.js')
const { createDrillTensorParams } = require('./drill-tensor-params.js')
const { createDrillTensors } = require('./drill-tensors.js')
const { createDrillCanvas } = require('./drill-canvas.js')
const { createDrillHelpers } = require('./drill-helpers.js')
const { createDrillLayerOps } = require('./drill-layer-ops.js')
const { createDrillLayerView } = require('./drill-layer-view.js')
const { createDrillTensorGrid } = require('./drill-tensor-grid.js')
const { createDrillTensorView } = require('./drill-tensor-view.js')
const { createDrillLevels } = require('./drill-levels.js')
const { createDrillNeuronTrace } = require('./drill-neuron-trace.js')
const { createDrillNeuronBars } = require('./drill-neuron-bars.js')
const { createDrillNeuronPlots } = require('./drill-neuron-plots.js')
const { createDrillNeuronTerms } = require('./drill-neuron-terms.js')
const { createDrillNeuronFanin } = require('./drill-neuron-fanin.js')
const { createDrillNeuron } = require('./drill-neuron.js')
const { createModelClean } = require('./model-clean.js')
const { createModelState } = require('./model-state.js')
const { createPathsLookup } = require('./paths-lookup.js')
const { createPaths } = require('./paths-and-cards.js')
const { createCardsSummary } = require('./cards-summary.js')
const { createCardsLevel } = require('./cards-level.js')
const { createStillHelpers } = require('./still-helpers.js')
const { createStillRender } = require('./still-render.js')
const { createViewerCss } = require('./viewer-css.js')
const { createViewerDom } = require('./viewer-dom.js')
const { createViewerEvents } = require('./viewer-events.js')
const { createViewerAttach } = require('./viewer-attach.js')
const { createPytorchHelper } = require('./pytorch-helper.js')

const M1B_FACTORIES = [
  createDrillMath,
  createDrillValuesBudget,
  createDrillValuesOps,
  createDrillValues,
  createDrillOps,
  createDrillTensorParams,
  createDrillTensors,
  createDrillCanvas,
  createDrillHelpers,
  createDrillLayerOps,
  createDrillLayerView,
  createDrillTensorGrid,
  createDrillTensorView,
  createDrillLevels,
  createDrillNeuronTrace,
  createDrillNeuronBars,
  createDrillNeuronPlots,
  createDrillNeuronTerms,
  createDrillNeuronFanin,
  createDrillNeuron,
  createModelClean,
  createModelState,
  createPathsLookup,
  createPaths,
  createCardsSummary,
  createCardsLevel,
  createStillHelpers,
  createStillRender,
  createViewerCss,
  createViewerDom,
  createViewerEvents,
  createViewerAttach,
  createPytorchHelper,
]

const FACTORIES = M1A_FACTORIES.concat(M1B_FACTORIES)

function safeScriptJson(value) {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029')
}

const CLOSING_SCRIPT_RE = new RegExp('<' + '/script', 'gi')

function escapeInlineScript(script) {
  return String(script).replace(CLOSING_SCRIPT_RE, function (closing) {
    return '<\\/' + closing.slice(2)
  })
}

let cachedBrowserScript = null

function buildNeuralNetBrowserScript() {
  if (cachedBrowserScript) return cachedBrowserScript
  var calls = FACTORIES.map(function (fn) {
    return '  add((' + fn.toString() + ')(d));'
  }).join('\n')
  var body =
    '(function () {\n' +
    "  'use strict';\n" +
    '  var TEMPLATES = ' +
    safeScriptJson(TEMPLATES) +
    ';\n' +
    '  var d = Object.create(null);\n' +
    '  d.TEMPLATES = TEMPLATES;\n' +
    '  function add(o) {\n' +
    '    for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) d[k] = o[k];\n' +
    '  }\n' +
    calls +
    '\n' +
    '  d.NN = { parse: d.parse, graph: d.graph, drawBlocks: d.drawBlocks, drawTensors: d.drawTensors, drawNeurons: d.drawNeurons, drawTable: d.drawTable, neuronLayers: d.neuronLayers, pytorch: d.nnPytorch, fmt: d.fmt, num: d.num, compact: d.compact, FAM: d.FAM, LAYERS: d.LAYERS, famColor: d.famColor };\n' +
    '  d.DRILL = { Values: d.Values, layerTensors: d.layerTensors, drawLayer: d.drawLayer, drawTensor: d.drawTensor, drawSlice: d.drawSlice, drawNeuron: d.drawNeuron, neuronChain: d.neuronChain, fanInTerms: d.fanInTerms, ACT: d.ACT, OPS: d.OPS, f2: d.f2, idxText: d.idxText, shapeText: d.shapeText };\n' +
    '  return d;\n' +
    '})()'
  cachedBrowserScript = escapeInlineScript(
    'var NeuralNetRuntime = ' +
      body +
      ';\nif (typeof window !== "undefined") window.NeuralNetRuntime = NeuralNetRuntime;'
  )
  return cachedBrowserScript
}

module.exports = { buildNeuralNetBrowserScript, safeScriptJson, escapeInlineScript }
