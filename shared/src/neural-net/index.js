const { fmt, num, compact } = require('./shapes-and-helpers.js')
const { FAM, famColor } = require('./palette.js')
const { LAYERS } = require('./layers-seq.js')
const { parse } = require('./spec-parser.js')
const { graph, neuronLayers } = require('./graph-layout.js')
const { drawBlocks } = require('./draw-blocks.js')
const { drawTensors } = require('./draw-tensors.js')
const { drawNeurons } = require('./draw-neurons.js')
const { drawTable } = require('./draw-table.js')
const { nnPytorch } = require('./pytorch-codegen.js')
const { TEMPLATES } = require('./templates.js')

const { ACT, f2 } = require('./drill-math.js')
const { Values } = require('./drill-values.js')
const { OPS } = require('./drill-ops.js')
const { layerTensors } = require('./drill-tensors.js')
const { idxText, shapeText } = require('./drill-canvas.js')
const { drawLayer, drawTensor, drawSlice } = require('./drill-levels.js')
const { neuronChain, fanInTerms } = require('./drill-neuron-trace.js')
const { drawNeuron } = require('./drill-neuron.js')
const { FIELDS, VIEWS, FLOWS, clean, fromTemplate, stepText } = require('./model-clean.js')
const { context, contextAll, stepCount, expand, stateAt } = require('./model-state.js')
const { resolve, pathOf, trailOf, neuralNetPathOk } = require('./paths-and-cards.js')
const { cardHtml } = require('./cards-summary.js')
const { levelCardHtml } = require('./cards-level.js')
const { still, box } = require('./still-render.js')
const { CSS, ensureCss } = require('./viewer-css.js')
const { attach } = require('./viewer-attach.js')
const { pytorch } = require('./pytorch-helper.js')
const { buildNeuralNetBrowserScript } = require('./browser-script.js')

const NN = {
  parse,
  graph,
  drawBlocks,
  drawTensors,
  drawNeurons,
  drawTable,
  neuronLayers,
  pytorch: nnPytorch,
  fmt,
  num,
  compact,
  FAM,
  LAYERS,
  famColor,
}

const DRILL = {
  Values,
  layerTensors,
  drawLayer,
  drawTensor,
  drawSlice,
  drawNeuron,
  neuronChain,
  fanInTerms,
  ACT,
  OPS,
  f2,
  idxText,
  shapeText,
}

module.exports = {
  clean,
  fromTemplate,
  parse,
  graph,
  box,
  still,
  pytorch,
  expand,
  stateAt,
  stepCount,
  stepText,
  resolve,
  pathOf,
  trailOf,
  neuralNetPathOk,
  TEMPLATES,
  buildNeuralNetBrowserScript,
  context,
  contextAll,
  attach,
  cardHtml,
  levelCardHtml,
  CSS,
  ensureCss,
  FIELDS,
  VIEWS,
  FLOWS,
  NN,
  DRILL,
}
