import { describe, expect, it } from 'vitest'
import { generateLatexIframeHtml } from './latex-element-renderer'

describe('latex element renderer', () => {
  it('[cap:element.latex depth:behavior] normalizes display math wrappers for preview rendering', () => {
    const html = generateLatexIframeHtml('\\[ E = mc^2 \\]')

    expect(html).toContain('E = mc^2')
    expect(html).not.toContain('\\\\[')
  })

  it('uses local vendor runtimes and escapes LaTeX/TikZ script-breakout content', () => {
    const latexHtml = generateLatexIframeHtml('</script><script>evil()</script>')
    const tikzHtml = generateLatexIframeHtml(
      '\\begin{tikzpicture}</script><script>evil()</script>\\end{tikzpicture}'
    )

    for (const html of [latexHtml, tikzHtml]) {
      expect(html).toContain('/vendor/katex/dist/katex.min.css')
      expect(html).toContain('/vendor/katex/dist/katex.min.js')
      expect(html).not.toContain('cdn.jsdelivr.net')
      expect(html).not.toContain('</script><script>evil()')
    }

    expect(tikzHtml).toContain('/vendor/tikzjax/fonts.css')
    expect(tikzHtml).toContain('/vendor/tikzjax/tikzjax.js')
    expect(tikzHtml).not.toContain('tikzjax.com')
    expect(tikzHtml).toContain('\\u003c/script>')
  })

  it('sanitizes textColor and fontSize and includes restrictive CSP meta tag', () => {
    const html = generateLatexIframeHtml('x^2', {
      textColor: 'red;}</style><script>alert(1)</script>',
      fontSize: '18px;}</style><img src=x onerror=alert(2)>',
    })

    expect(html).toContain('color: #ffffff; font-size: 16px;')
    expect(html).not.toContain('alert(1)')
    expect(html).not.toContain('alert(2)')
    expect(html).toContain('http-equiv="Content-Security-Policy"')
    expect(html).toContain("default-src 'none'")
    expect(html).toContain("connect-src 'none'")
  })

  it('renders LaTeX tabular preview with inline KaTeX cell typesetting and zero CDN URLs', () => {
    const html = generateLatexIframeHtml(
      '\\begin{table}\\caption{Scores}\\begin{tabular}{|l|r|}\\hline Name & $x^2$ \\\\ \\hline Alice & 10 \\\\ \\hline\\end{tabular}\\end{table}'
    )

    expect(html).toContain('ns-latex-table')
    expect(html).toMatch(/<caption[^>]*>Scores<\/caption>/)
    expect(html).toContain('data-math-latex="x^2"')
    expect(html).toContain("document.querySelectorAll('span[data-math-latex]')")
    expect(html).toContain('/vendor/katex/dist/katex.min.js')
    expect(html).not.toContain('cdn.jsdelivr.net')
  })
})
