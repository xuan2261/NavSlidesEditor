const { createShapesAndHelpers } = require('./shapes-and-helpers.js')
const { createPalette } = require('./palette.js')
const { createLayersConv } = require('./layers-conv.js')
const { createLayersNormMerge } = require('./layers-norm-merge.js')
const { createLayersAttn } = require('./layers-attn.js')
const { createLayersSeq } = require('./layers-seq.js')
const { createSpecParserTokens } = require('./spec-parser-tokens.js')
const { createSpecParserInfer } = require('./spec-parser-infer.js')
const { createSpecParser } = require('./spec-parser.js')
const { createGraphLayout } = require('./graph-layout.js')
const { createSvgHelpers } = require('./svg-helpers.js')
const { createLayoutBlocksWrap } = require('./layout-blocks-wrap.js')
const { createLayoutBlocks } = require('./layout-blocks.js')
const { createDrawBlocksFrames } = require('./draw-blocks-frames.js')
const { createDrawBlocksRoute } = require('./draw-blocks-route.js')
const { createDrawBlocksEdges } = require('./draw-blocks-edges.js')
const { createDrawBlocksNodes } = require('./draw-blocks-nodes.js')
const { createDrawBlocks } = require('./draw-blocks.js')
const { createDrawTensorsBox } = require('./draw-tensors-box.js')
const { createDrawTensors } = require('./draw-tensors.js')
const { createDrawNeurons } = require('./draw-neurons.js')
const { createDrawTableRows } = require('./draw-table-rows.js')
const { createDrawTable } = require('./draw-table.js')
const { createPytorchEmitCore } = require('./pytorch-emit-core.js')
const { createPytorchEmitSeq } = require('./pytorch-emit-seq.js')
const { createPytorchBlockEmit } = require('./pytorch-block-emit.js')
const { createPytorchCodegen } = require('./pytorch-codegen.js')

const M1A_FACTORIES = [
  createShapesAndHelpers,
  createPalette,
  createLayersConv,
  createLayersNormMerge,
  createLayersAttn,
  createLayersSeq,
  createSpecParserTokens,
  createSpecParserInfer,
  createSpecParser,
  createGraphLayout,
  createSvgHelpers,
  createLayoutBlocksWrap,
  createLayoutBlocks,
  createDrawBlocksFrames,
  createDrawBlocksRoute,
  createDrawBlocksEdges,
  createDrawBlocksNodes,
  createDrawBlocks,
  createDrawTensorsBox,
  createDrawTensors,
  createDrawNeurons,
  createDrawTableRows,
  createDrawTable,
  createPytorchEmitCore,
  createPytorchEmitSeq,
  createPytorchBlockEmit,
  createPytorchCodegen,
]

module.exports = { M1A_FACTORIES }
