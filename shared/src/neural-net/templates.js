function createTemplates(d) {
  return { TEMPLATES: d.TEMPLATES_CONV.concat(d.TEMPLATES_SEQ) }
}

const { TEMPLATES_CONV } = require('./templates-conv.js')
const { TEMPLATES_SEQ } = require('./templates-seq.js')

const api = createTemplates({ TEMPLATES_CONV, TEMPLATES_SEQ })
module.exports = { ...api, createTemplates }
