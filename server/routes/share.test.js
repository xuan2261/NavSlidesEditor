import { describe, it, expect, beforeEach, beforeAll } from 'vitest'
import request from 'supertest'
import express from 'express'
import bcrypt from 'bcryptjs'
import * as storage from '../services/storage.js'
import shareRouter from './share.js'

describe('Share API', () => {
  const app = express()
  app.use(express.json())
  app.use('/api/presentations', shareRouter)

  let presId = 'pres-1'
  let initialTokens = {}

  beforeAll(async () => {
    storage.initDataFiles()
    let presentations = await storage.readPresentations()
    if (presentations.length === 0) {
      // Create a dummy presentation for CI testing
      presentations = [{ id: 'pres-1', title: 'Test', slides: [] }]
      await storage.writePresentations(presentations)
    }
    presId = presentations[0].id
  })

  beforeEach(async () => {
    initialTokens = await storage.readShareTokens()
  })

  it('should upgrade old string token to object', async () => {
    const tokens = { ...initialTokens, 'old-token': presId }
    await storage.writeShareTokens(tokens)
    const res = await request(app).get(`/api/presentations/${presId}/shares`)
    expect(res.status).toBe(200)
  })

  it('should create a new share link with password and expiry', async () => {
    const res = await request(app)
      .post(`/api/presentations/${presId}/share`)
      .send({ name: 'Client Link', password: 'secret123', expiresInDays: 7 })

    if (res.status !== 200) console.error(res.body, res.text)
    expect(res.status).toBe(200)
    expect(res.body).toHaveProperty('token')

    const token = res.body.token
    const tokens = await storage.readShareTokens()
    expect(tokens[token].presentationId).toBe(presId)
    expect(tokens[token].name).toBe('Client Link')

    // check password hash
    const isValid = await bcrypt.compare('secret123', tokens[token].password)
    expect(isValid).toBe(true)
  })

  it('should list all share links for a presentation', async () => {
    const tokens = {
      ...initialTokens,
      t1: { presentationId: presId, name: 'A' },
      t2: { presentationId: presId, name: 'B' },
      t3: { presentationId: 'other', name: 'C' },
    }
    await storage.writeShareTokens(tokens)
    const res = await request(app).get(`/api/presentations/${presId}/shares`)
    expect(res.status).toBe(200)
    expect(res.body.shares.length).toBeGreaterThanOrEqual(2)
  })
})

describe('App Health, Vendor 404 Fallback, and Multilingual Share View', () => {
  let app

  beforeAll(async () => {
    storage.initDataFiles()
    const mod = await import('../index.js')
    app = mod.app || mod.default?.app
  })

  it('serves GET /api/health without readiness or auth barriers', async () => {
    const res = await request(app).get('/api/health')
    expect(res.status).toBe(200)
    expect(res.headers['cache-control']).toBe('no-store')
    expect(res.body).toMatchObject({
      ok: true,
      status: 'ok',
      version: expect.any(String),
    })
    expect(typeof res.body.uptime).toBe('number')
    expect(res.body.uptime).toBeGreaterThanOrEqual(0)
  })

  it('returns 404 JSON for missing /vendor assets instead of falling through', async () => {
    const missing = await request(app).get('/vendor/missing-lib/does-not-exist.js')
    expect(missing.status).toBe(404)
    expect(missing.headers['content-type']).toContain('application/json')
    expect(missing.body).toEqual({ error: 'Vendor asset not found' })

    const valid = await request(app).get('/vendor/katex/dist/katex.min.js')
    expect(valid.status).toBe(200)
  })

  it('negotiates share language via ?lang, shareLang, Accept-Language, and base lang with notes excluded', async () => {
    const deckPinnedId = `share-i18n-pinned-${Date.now()}`
    const deckAutoId = `share-i18n-auto-${Date.now()}`
    const pinnedToken = `tok-pinned-${Date.now()}`
    const autoToken = `tok-auto-${Date.now()}`

    const { setTranslation } = await import('revealjs-shared')
    const makeDeck = (id, shareLang) => {
      let deck = {
        id,
        title: 'English Deck',
        lang: 'en',
        languages: ['vi', 'fr'],
        ...(shareLang ? { shareLang } : {}),
        slides: [
          {
            id: 's1',
            notes: 'Secret English Speaker Note',
            elements: [
              {
                id: 'e1',
                type: 'text',
                x: 20,
                y: 20,
                width: 300,
                height: 80,
                content: '<p>Hello World</p>',
              },
            ],
          },
        ],
      }
      deck = setTranslation(
        deck,
        'vi',
        { scope: 'slide', slideId: 's1', path: ['notes'] },
        'Secret Vietnamese Speaker Note'
      )
      deck = setTranslation(
        deck,
        'fr',
        { scope: 'slide', slideId: 's1', path: ['notes'] },
        'Secret French Speaker Note'
      )
      deck = setTranslation(
        deck,
        'vi',
        { scope: 'element', slideId: 's1', elementId: 'e1', path: ['content'] },
        '<p>Xin chao</p>'
      )
      deck = setTranslation(
        deck,
        'fr',
        { scope: 'element', slideId: 's1', elementId: 'e1', path: ['content'] },
        '<p>Bonjour</p>'
      )
      return deck
    }

    await storage.withPresentations((presentations) => {
      presentations.push(makeDeck(deckPinnedId, 'fr'), makeDeck(deckAutoId, null))
    })
    await storage.withShareTokens((tokens) => {
      tokens[pinnedToken] = { presentationId: deckPinnedId, views: 0 }
      tokens[autoToken] = { presentationId: deckAutoId, views: 0 }
    })

    // 1. shareLang ('fr') beats Accept-Language when ?lang is absent
    const pinnedRes = await request(app)
      .get(`/share/${pinnedToken}`)
      .set('Accept-Language', 'vi-VN,en;q=0.5')
    expect(pinnedRes.status).toBe(200)
    expect(pinnedRes.text).toContain('lang="fr"')
    expect(pinnedRes.text).toContain('Bonjour')
    expect(pinnedRes.text).not.toContain('Secret')
    expect(pinnedRes.text).not.toContain('<aside class="notes">')
    expect(pinnedRes.text).toContain('ns-lang-switcher')

    // 2. ?lang overrides shareLang
    const queryRes = await request(app)
      .get(`/share/${pinnedToken}?lang=vi`)
      .set('Accept-Language', 'fr-FR')
    expect(queryRes.status).toBe(200)
    expect(queryRes.text).toContain('lang="vi"')
    expect(queryRes.text).toContain('Xin chao')
    expect(queryRes.text).not.toContain('Secret')

    // 3. ?lang=en overrides shareLang back to base language
    const baseOverrideRes = await request(app).get(`/share/${pinnedToken}?lang=en`)
    expect(baseOverrideRes.status).toBe(200)
    expect(baseOverrideRes.text).toContain('lang="en"')
    expect(baseOverrideRes.text).toContain('Hello World')

    // 4. Without shareLang, Accept-Language negotiates with base-language fallback
    const acceptRes = await request(app)
      .get(`/share/${autoToken}`)
      .set('Accept-Language', 'de-DE;q=0.3,vi-VN;q=0.9')
    expect(acceptRes.status).toBe(200)
    expect(acceptRes.text).toContain('lang="vi"')
    expect(acceptRes.text).toContain('Xin chao')
    expect(acceptRes.text).not.toContain('Secret')

    // 5. Unmatched Accept-Language falls back to deck.lang ('en')
    const fallbackRes = await request(app)
      .get(`/share/${autoToken}`)
      .set('Accept-Language', 'de-DE,es;q=0.8')
    expect(fallbackRes.status).toBe(200)
    expect(fallbackRes.text).toContain('lang="en"')
    expect(fallbackRes.text).toContain('Hello World')
  })

  it('clamps unconfigured ?lang= on GET /share/:token when deck.lang is omitted', async () => {
    const deckId = `share-i18n-nolang-${Date.now()}`
    const token = `tok-nolang-${Date.now()}`
    const { setTranslation } = await import('revealjs-shared')
    let deck = {
      id: deckId,
      title: 'No Base Lang Share',
      languages: ['vi'],
      slides: [
        {
          id: 's1',
          notes: 'Secret Note',
          elements: [
            {
              id: 'e1',
              type: 'text',
              x: 20,
              y: 20,
              width: 300,
              height: 80,
              content: '<p>Base Content</p>',
            },
          ],
        },
      ],
    }
    deck = setTranslation(
      deck,
      'vi',
      { scope: 'element', slideId: 's1', elementId: 'e1', path: ['content'] },
      '<p>Noi dung VI</p>'
    )

    await storage.withPresentations((presentations) => {
      presentations.push(deck)
    })
    await storage.withShareTokens((tokens) => {
      tokens[token] = { presentationId: deckId, views: 0 }
    })

    try {
      const badRes = await request(app).get(`/share/${token}?lang=xx-abc`)
      expect(badRes.status).toBe(200)
      expect(badRes.text).toContain('lang="en"')
      expect(badRes.text).not.toContain('xx-abc')
      expect(badRes.text).toContain('Base Content')
      expect(badRes.text).not.toContain('<aside class="notes">')

      const rtlRes = await request(app).get(`/share/${token}?lang=ar`)
      expect(rtlRes.status).toBe(200)
      expect(rtlRes.text).toContain('lang="en"')
      expect(rtlRes.text).not.toContain('direction: rtl; text-align: right;')

      const viRes = await request(app).get(`/share/${token}?lang=VI`)
      expect(viRes.status).toBe(200)
      expect(viRes.text).toContain('lang="vi"')
      expect(viRes.text).toContain('Noi dung VI')
    } finally {
      await storage.withPresentations((presentations) =>
        presentations.filter((item) => item.id !== deckId)
      )
      await storage.withShareTokens((tokens) => {
        delete tokens[token]
      })
    }
  })

  it('clamps unconfigured ?lang= before shareLang and Accept-Language without bypassing explicit base lang', async () => {
    const suffix = Date.now()
    const pinnedId = `share-i18n-clamp-pin-${suffix}`
    const acceptId = `share-i18n-clamp-acc-${suffix}`
    const ptId = `share-i18n-clamp-pt-${suffix}`
    const pinnedTok = `tok-clamp-pin-${suffix}`
    const acceptTok = `tok-clamp-acc-${suffix}`
    const ptTok = `tok-clamp-pt-${suffix}`

    const { setTranslation } = await import('revealjs-shared')
    const buildDeck = (id, { lang, shareLang, languages = ['vi', 'fr'], baseText = 'Base EN' }) => {
      let deck = {
        id,
        title: 'Clamp Share Test',
        ...(lang ? { lang } : {}),
        ...(shareLang ? { shareLang } : {}),
        languages,
        slides: [
          {
            id: 's1',
            elements: [
              {
                id: 'e1',
                type: 'text',
                x: 20,
                y: 20,
                width: 300,
                height: 80,
                content: `<p>${baseText}</p>`,
              },
            ],
          },
        ],
      }
      if (languages.includes('vi')) {
        deck = setTranslation(
          deck,
          'vi',
          { scope: 'element', slideId: 's1', elementId: 'e1', path: ['content'] },
          '<p>Noi dung VI</p>'
        )
      }
      if (languages.includes('fr')) {
        deck = setTranslation(
          deck,
          'fr',
          { scope: 'element', slideId: 's1', elementId: 'e1', path: ['content'] },
          '<p>Contenu FR</p>'
        )
      }
      return deck
    }

    await storage.withPresentations((presentations) => {
      presentations.push(
        buildDeck(pinnedId, { shareLang: 'vi' }),
        buildDeck(acceptId, {}),
        buildDeck(ptId, { lang: 'pt_br', languages: ['vi'], shareLang: 'vi', baseText: 'Base PT' })
      )
    })
    await storage.withShareTokens((tokens) => {
      tokens[pinnedTok] = { presentationId: pinnedId, views: 0 }
      tokens[acceptTok] = { presentationId: acceptId, views: 0 }
      tokens[ptTok] = { presentationId: ptId, views: 0 }
    })

    try {
      const badPinned = await request(app)
        .get(`/share/${pinnedTok}?lang=xx-abc`)
        .set('Accept-Language', 'fr-FR')
      expect(badPinned.status).toBe(200)
      expect(badPinned.text).toContain('lang="vi"')
      expect(badPinned.text).toContain('Noi dung VI')

      const rtlPinned = await request(app).get(`/share/${pinnedTok}?lang=ar`)
      expect(rtlPinned.status).toBe(200)
      expect(rtlPinned.text).toContain('lang="vi"')
      expect(rtlPinned.text).not.toContain('direction: rtl; text-align: right;')

      const basePinned = await request(app).get(`/share/${pinnedTok}?lang=en`)
      expect(basePinned.status).toBe(200)
      expect(basePinned.text).toContain('lang="en"')
      expect(basePinned.text).toContain('Base EN')

      const badAccept = await request(app)
        .get(`/share/${acceptTok}?lang=xx-abc`)
        .set('Accept-Language', 'fr-FR')
      expect(badAccept.status).toBe(200)
      expect(badAccept.text).toContain('lang="fr"')
      expect(badAccept.text).toContain('Contenu FR')

      const ptEnFallback = await request(app).get(`/share/${ptTok}?lang=en`)
      expect(ptEnFallback.status).toBe(200)
      expect(ptEnFallback.text).toContain('lang="vi"')

      const ptBadFallback = await request(app).get(`/share/${ptTok}?lang=xx-abc`)
      expect(ptBadFallback.status).toBe(200)
      expect(ptBadFallback.text).toContain('lang="vi"')

      const ptBase = await request(app).get(`/share/${ptTok}?lang=pt_br`)
      expect(ptBase.status).toBe(200)
      expect(ptBase.text).toContain('lang="pt-BR"')
      expect(ptBase.text).toContain('Base PT')
    } finally {
      const created = new Set([pinnedId, acceptId, ptId])
      await storage.withPresentations((presentations) =>
        presentations.filter((item) => !created.has(item.id))
      )
      await storage.withShareTokens((tokens) => {
        delete tokens[pinnedTok]
        delete tokens[acceptTok]
        delete tokens[ptTok]
      })
    }
  })
})
