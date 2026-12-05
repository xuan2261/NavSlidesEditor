const express = require('express')
const { readShareTokens, readAnalytics, withAnalytics } = require('../services/storage')

const router = express.Router()
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype'])
const VALID_ID_RE = /^[a-zA-Z0-9_-]{1,200}$/

function isValidAnalyticsId(id) {
  return typeof id === 'string' && VALID_ID_RE.test(id) && !FORBIDDEN_KEYS.has(id)
}

router.param('id', (req, res, next, val) => {
  if (!isValidAnalyticsId(val)) return res.status(400).json({ error: 'Invalid ID format' })
  next()
})

function getReferrerHost(value) {
  if (!value) return ''
  try {
    const url = new URL(String(value))
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.hostname : ''
  } catch {
    return ''
  }
}

function getLinkLabel(token, shareTokens) {
  const tokenData =
    typeof token === 'string' &&
    !FORBIDDEN_KEYS.has(token) &&
    shareTokens &&
    Object.hasOwn(shareTokens, token)
      ? shareTokens[token]
      : null
  if (tokenData && typeof tokenData === 'object' && tokenData.name) {
    return String(tokenData.name).slice(0, 200)
  }
  return tokenData ? 'Share link' : 'Revoked share link'
}

// Record a view event (called internally from share route)
async function recordView(presentationId, token, referrer = '') {
  if (!isValidAnalyticsId(presentationId)) return
  await withAnalytics((analytics) => {
    if (!Object.hasOwn(analytics, presentationId) || !analytics[presentationId]) {
      analytics[presentationId] = { totalViews: 0, events: [] }
    }
    analytics[presentationId].totalViews++
    const events = analytics[presentationId].events
    events.push({
      timestamp: new Date().toISOString(),
      token,
      referrerHost: getReferrerHost(referrer),
    })
    if (events.length > 200) {
      analytics[presentationId].events = events.slice(-200)
    }
  })
}

// GET /api/analytics/:id — owner/editor surface. Deployment authentication is
// supplied by the operator's reverse proxy; share tokens are never accepted as
// analytics capabilities.
router.get('/:id', async (req, res) => {
  try {
    const id = req.params.id
    if (!isValidAnalyticsId(id)) return res.status(400).json({ error: 'Invalid ID format' })
    const [analytics, shareTokens] = await Promise.all([readAnalytics(), readShareTokens()])
    const data =
      Object.hasOwn(analytics, id) && analytics[id] ? analytics[id] : { totalViews: 0, events: [] }
    const events = Array.isArray(data.events) ? data.events : []

    const dailyMap = new Map()
    const linkMap = new Map()
    for (const event of events) {
      const day = String(event.timestamp || '').split('T')[0]
      if (day) dailyMap.set(day, (dailyMap.get(day) || 0) + 1)

      const label = getLinkLabel(event.token, shareTokens)
      linkMap.set(label, (linkMap.get(label) || 0) + 1)
    }

    const dailyViews = [...dailyMap.entries()]
      .map(([date, count]) => ({ date, count }))
      .sort((left, right) => left.date.localeCompare(right.date))
    const byLinkLabels = Object.fromEntries(linkMap)
    const recentEvents = events
      .slice(-20)
      .reverse()
      .map((event) => ({
        timestamp: event.timestamp,
        referrerHost: event.referrerHost || getReferrerHost(event.referrer),
      }))

    res.set('Cache-Control', 'no-store')
    res.json({
      totalViews: Number(data.totalViews) || 0,
      dailyViews,
      byLinkLabels,
      recentEvents,
    })
  } catch {
    res.status(500).json({ error: 'Failed to load analytics' })
  }
})

module.exports = router
module.exports.recordView = recordView
