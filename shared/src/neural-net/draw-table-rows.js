function createDrawTableRows(d) {
  var ownProp = d.ownProp

  var HOP = Object.prototype.hasOwnProperty

  function collectTableRows(M, G, o) {
    var rows = []
    var closed = ownProp(o, 'closed')
    var seenG = Object.create(null)
    var seenH = Object.create(null)
    var lastOpenG = null
    var lastMultG = null
    var lastMultVal = 1
    function safeMul(p, m) {
      if (!p || !m) return 0
      var v = p * m
      return isFinite(v) ? v : 0
    }
    M.nodes.forEach(function (n) {
      var gc = null
      var gcIdx = -1
      for (var i = 0; i < n.groups.length; i++) {
        var gid = n.groups[i]
        if (closed && HOP.call(closed, gid) && closed[gid]) {
          gc = gid
          gcIdx = i
          break
        }
      }
      if (gc != null) {
        if (!seenG[gc]) {
          seenG[gc] = true
          var grp = M.groups[gc]
          var grRep = isFinite(grp.repeat) && grp.repeat > 1 ? ' ×' + grp.repeat : ''
          rows.push({
            g: gc,
            head: null,
            err: false,
            key: 'g' + gc,
            depth: gcIdx,
            name: grp.name + grRep + ' ▸',
            shape: grp.out,
            params: safeMul(grp.params, grp.repeat),
          })
        }
        return
      }
      if (n.groups !== lastOpenG) {
        n.groups.forEach(function (gid, di) {
          if (!seenH[gid]) {
            seenH[gid] = true
            var gh = M.groups[gid]
            var ghRep = isFinite(gh.repeat) && gh.repeat > 1 ? ' ×' + gh.repeat : ''
            rows.push({
              g: null,
              head: gid,
              err: false,
              key: 'g' + gid,
              depth: di,
              name: gh.name + ghRep + ' ▾',
              params: safeMul(gh.params, gh.repeat),
              shape: null,
            })
          }
        })
        lastOpenG = n.groups
      }
      var multVal = 0
      if (n.params) {
        if (n.groups !== lastMultG) {
          lastMultG = n.groups
          lastMultVal = M.mult(n)
        }
        multVal = lastMultVal
      }
      var dn = G.map[n.id]
      rows.push({
        g: null,
        head: null,
        key: dn ? dn.key : 'n' + n.id,
        depth: n.groups.length,
        name: n.label,
        shape: n.out,
        params: safeMul(n.params, multVal),
        err: !!n.err,
      })
    })
    return rows
  }

  return { collectTableRows: collectTableRows }
}

const sh = require('./shapes-and-helpers.js')
const api = createDrawTableRows(sh)
module.exports = { ...api, createDrawTableRows }
