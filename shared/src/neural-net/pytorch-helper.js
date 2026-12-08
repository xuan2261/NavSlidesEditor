function createPytorchHelper(d) {
  var ownProp = d.ownProp
  var nnPytorch = d.nnPytorch
  var clean = d.clean
  var context = d.context
  var TEMPLATES = d.TEMPLATES

  function pytorch(target, className) {
    if (Array.isArray(ownProp(target, 'nodes')) && Array.isArray(ownProp(target, 'groups'))) {
      return nnPytorch(target, className)
    }
    var m = clean(target)
    var M = context(m, m.open).M
    if (M.errors.length) {
      return (
        '# Fix the problems in the spec first:\n' +
        M.errors
          .map(function (e) {
            return '#   line ' + e.line + ': ' + e.msg
          })
          .join('\n')
      )
    }
    var tpl = null
    for (var i = 0; i < TEMPLATES.length; i++) {
      if (TEMPLATES[i].text === m.spec) {
        tpl = TEMPLATES[i]
        break
      }
    }
    var raw = tpl
      ? tpl.cls
      : (m.title || '')
          .replace(/[^A-Za-z0-9]+(.)?/g, function (_, c) {
            return c ? c.toUpperCase() : ''
          })
          .replace(/^[^A-Za-z]+/, '') || 'Net'
    var cls = className || raw.charAt(0).toUpperCase() + raw.slice(1)
    return nnPytorch(M, cls)
  }

  return { pytorch: pytorch }
}

const sh = require('./shapes-and-helpers.js')
const pg = require('./pytorch-codegen.js')
const mc = require('./model-clean.js')
const ms = require('./model-state.js')
const tpl = require('./templates.js')
const api = createPytorchHelper({ ...sh, ...pg, ...mc, ...ms, ...tpl })
module.exports = { ...api, createPytorchHelper }
