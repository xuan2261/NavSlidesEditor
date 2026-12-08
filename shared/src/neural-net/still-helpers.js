function createStillHelpers(d) {
  var drillEsc = d.drillEsc
  var ownProp = d.ownProp

  var SANS_UI = "'Helvetica Neue', Arial, sans-serif"

  function own(svg) {
    var h = 2166136261
    for (var i = 0; i < svg.length; i += 7) {
      h ^= svg.charCodeAt(i)
      h = Math.imul(h, 16777619)
    }
    return svg.replace(/(nn|dz)-arrow/g, '$1-arrow-' + (h >>> 0).toString(36))
  }

  function msgSvg(text, dark) {
    var ink = dark ? '#aab3c4' : '#4c5566'
    return (
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 120" preserveAspectRatio="xMidYMid meet">' +
      '<text x="240" y="64" text-anchor="middle" font-family="' +
      SANS_UI +
      '" font-size="14" fill="' +
      ink +
      '">' +
      drillEsc(text) +
      '</text></svg>'
    )
  }

  function aspectOf(model, opts) {
    var w = ownProp(model, 'width')
    var h = ownProp(model, 'height')
    var a = ownProp(opts, 'aspect') || ownProp(model, 'aspect') || (w > 0 && h > 0 ? w / h : 0)
    return a > 0.2 && a < 12 ? Math.round(a * 100) / 100 : 0
  }

  function viewBoxOf(svg) {
    var v = /viewBox="([^"]+)"/.exec(svg)
    return v ? v[1].split(/\s+/).map(Number) : [0, 0, 400, 300]
  }

  return { SANS_UI: SANS_UI, own: own, msgSvg: msgSvg, aspectOf: aspectOf, viewBoxOf: viewBoxOf }
}

const sh = require('./shapes-and-helpers.js')
const dm = require('./drill-math.js')
const api = createStillHelpers({ ...sh, ...dm })
module.exports = { ...api, createStillHelpers }
