import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import navigationPolicy from '../../electron/navigation-policy.js'
import desktopCsp from '../../electron/content-security-policy.js'

const { isTrustedAppUrl, isExternalHttpUrl } = navigationPolicy
const APP_ORIGIN = 'http://127.0.0.1:3002'
const { DESKTOP_CSP, withDesktopCsp } = desktopCsp
const root = resolve(__dirname, '..', '..')

describe('Electron desktop runtime & packaging contracts', () => {
  it('permits Reveal presentation tabs launched via F5 and Shift+F5', () => {
    // F5: From beginning
    const f5Url = `${APP_ORIGIN}/api/presentations/deck-123/present`
    expect(isTrustedAppUrl(f5Url, APP_ORIGIN)).toBe(true)

    // Shift+F5: From current coordinates
    const shiftF5Url = `${APP_ORIGIN}/api/presentations/deck-123/present#/2/1`
    expect(isTrustedAppUrl(shiftF5Url, APP_ORIGIN)).toBe(true)

    // Fallback blob URL for unsaved/offline presentations
    const blobUrl = `blob:${APP_ORIGIN}/b952c1e4-8c82-4f3a-939e-4c59a34d7d11#/1/0`
    expect(isTrustedAppUrl(blobUrl, APP_ORIGIN)).toBe(true)
  })

  it('rejects untrusted or lookalike origins from opening in the Electron shell', () => {
    const maliciousUrls = [
      'http://127.0.0.1:3002@attacker.com/exploit',
      'http://127.0.0.1:3003/api/presentations/deck-123/present',
      'https://attacker.com/fake-login',
      'file:///C:/Windows/System32/cmd.exe',
      'javascript:alert(1)',
      'data:text/html,<script>alert(1)</script>',
      'blob:https://attacker.com/evil-blob',
    ]

    for (const url of maliciousUrls) {
      expect(isTrustedAppUrl(url, APP_ORIGIN)).toBe(false)
    }
  })

  it('routes valid external documentation and web links to shell.openExternal', () => {
    expect(isExternalHttpUrl('https://revealjs.com', APP_ORIGIN)).toBe(true)
    expect(isExternalHttpUrl('https://github.com/xuan2261/NavSlidesEditor', APP_ORIGIN)).toBe(true)
    expect(isExternalHttpUrl(`${APP_ORIGIN}/editor/deck-123`, APP_ORIGIN)).toBe(false)
  })

  it('applies a desktop-only policy that permits inline Reveal and packaged assets without eval or remote scripts', () => {
    const headers = withDesktopCsp({ 'Content-Type': ['text/html'] })
    const scriptSrc = DESKTOP_CSP.split(';')
      .map((directive) => directive.trim())
      .find((directive) => directive.startsWith('script-src '))
    expect(headers['Content-Security-Policy']).toEqual([DESKTOP_CSP])
    expect(scriptSrc).toBe("script-src 'self' 'unsafe-inline' blob:")
    expect(scriptSrc).not.toContain('https:')
    expect(DESKTOP_CSP).toContain("style-src 'self' 'unsafe-inline'")
    expect(DESKTOP_CSP).toContain("img-src 'self' data: blob:")
    expect(DESKTOP_CSP).toContain("font-src 'self' data:")
    expect(DESKTOP_CSP).toContain("connect-src 'self' ws://127.0.0.1:3002")
    expect(DESKTOP_CSP).not.toContain('unsafe-eval')

    const uploadHeaders = { 'content-security-policy': ["sandbox; default-src 'none'"] }
    expect(withDesktopCsp(uploadHeaders)).toBe(uploadHeaders)
  })

  it('registers explicit permission request and check handlers on the default Electron session', () => {
    const mainSource = readFileSync(resolve(root, 'electron', 'main.js'), 'utf8')
    expect(mainSource).toContain('setPermissionRequestHandler(')
    expect(mainSource).toContain('setPermissionCheckHandler(')
  })
})
