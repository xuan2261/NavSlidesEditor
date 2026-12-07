import { describe, expect, it } from 'vitest'
import { JSDOM } from 'jsdom'
import latexTable from './latex-table.js'

const { hasLatexTabular, renderLatexTabularHtml } = latexTable

describe('latex-table', () => {
  it('detects tabular, tabularx, and table environments accurately', () => {
    expect(hasLatexTabular('\\begin{tabular}{cc}a&b\\end{tabular}')).toBe(true)
    expect(hasLatexTabular('\\begin{tabularx}{\\textwidth}{lX}a&b\\end{tabularx}')).toBe(true)
    expect(hasLatexTabular('\\begin{table}[h]\\caption{T}\\end{table}')).toBe(true)
    expect(hasLatexTabular('\\begin{equation}x=1\\end{equation}')).toBe(false)
    expect(hasLatexTabular('plain text')).toBe(false)
  })

  it('parses table, caption, column specs, borders, and booktabs rules', () => {
    const tex = `
      \\begin{table}[htbp]
      \\begin{center}
      \\caption{Quarterly \\textbf{Results}}
      \\begin{tabular}{|l|c|r|p{120px}|*{2}{c|}}
      \\toprule
      Metric & Q1 & Q2 & Notes & A & B \\\\
      \\midrule
      Revenue & 100 & 120 & On track & 1 & 2 \\\\
      \\cmidrule(lr){2-3}\\cline{4-6}
      Margin & 20\\% & 22\\% & Steady & 3 & 4 \\\\
      \\bottomrule
      \\end{tabular}
      \\end{center}
      \\end{table}
    `
    const html = renderLatexTabularHtml(tex)
    const doc = new JSDOM(html).window.document
    expect(doc.querySelector('caption').innerHTML).toBe('Quarterly <strong>Results</strong>')
    const heads = [...doc.querySelectorAll('thead th')]
    expect(heads).toHaveLength(6)
    expect(heads[0].getAttribute('scope')).toBe('col')
    expect(heads[0].getAttribute('style')).toContain('text-align:left')
    expect(heads[1].getAttribute('style')).toContain('text-align:center')
    expect(heads[2].getAttribute('style')).toContain('text-align:right')
    expect(heads[3].getAttribute('style')).toContain('width:120px')
    expect(heads[4].getAttribute('style')).toContain('text-align:center')
    expect(heads[5].getAttribute('style')).toContain('border-right:1px solid')

    const rows = [...doc.querySelectorAll('tbody tr')]
    expect(rows).toHaveLength(2)
    expect(rows[1].children[0].getAttribute('style')).not.toContain('border-top:')
    expect(rows[1].children[1].getAttribute('style')).toContain('border-top:1px solid')
    expect(rows[1].children[3].getAttribute('style')).toContain('border-bottom:2px solid')
  })

  it('renders tabularx, multicolumn, multirow, macros, symbols, and inline math', () => {
    const tex = `
      \\begin{tabularx}{\\linewidth}{l m{80px} b{60px} X}
      \\hline
      \\multicolumn{2}{|c|}{\\textbf{Header}} & \\textit{Code} & \\emph{Math} \\\\
      \\hline
      \\multirow{2}{*}{Group} & \\texttt{fn()} & \\underline{u} & $x^2 + y_1$ \\\\
       & \\textsc{Small} & \\textcolor{#22c55e}{\\checkmark} & \\(a \\pm b\\) \\\\
      \\hline
      \\end{tabularx}
    `
    const doc = new JSDOM(renderLatexTabularHtml(tex)).window.document
    const th = doc.querySelector('thead th')
    expect(th.getAttribute('colspan')).toBe('2')
    expect(th.getAttribute('style')).toContain('text-align:center')
    expect(th.innerHTML).toBe('<strong>Header</strong>')

    const bodyRows = [...doc.querySelectorAll('tbody tr')]
    expect(bodyRows[0].children[0].getAttribute('rowspan')).toBe('2')
    expect(bodyRows[0].children[1].innerHTML).toBe('<code>fn()</code>')
    expect(bodyRows[0].children[2].innerHTML).toBe('<u>u</u>')
    expect(
      bodyRows[0].children[3].querySelector('span[data-math-latex]').getAttribute('data-math-latex')
    ).toBe('x^2 + y_1')
    // Row 1 skips covered col 0 so 3 cells remain aligned
    expect(bodyRows[1].children).toHaveLength(3)
    expect(bodyRows[1].children[0].innerHTML).toContain('font-variant:small-caps')
    expect(bodyRows[1].children[1].querySelector('span').getAttribute('style')).toBe(
      'color:#22c55e'
    )
    expect(
      bodyRows[1].children[2].querySelector('span[data-math-latex]').getAttribute('data-math-latex')
    ).toBe('a \\pm b')
  })

  it('handles escaped symbols and neutralizes XSS / unsafe CSS / attribute breakout', () => {
    const tex = `
      \\begin{tabular}{l p{10px;background:url(javascript:1)}}
      100\\% \\& \\$5 \\_ \\#1 \\ldots \\times \\pm \\checkmark & <script>alert(1)</script> \\\\
      \\textcolor{red" onclick="alert(1)}{Safe} & $" onclick="alert(2)$ \\\\
      \\end{tabular}
    `
    const html = renderLatexTabularHtml(tex)
    expect(html).not.toContain('<script>')
    expect(html).not.toContain('javascript:')
    expect(html).not.toContain('" onclick="')
    const doc = new JSDOM(html).window.document
    expect(doc.querySelector('[onclick]')).toBeNull()
    expect(doc.querySelector('td').textContent).toContain('100% & $5 _ #1 … × ± ✓')
    expect(doc.querySelectorAll('td')[1].getAttribute('style')).not.toContain('background')
    expect(doc.querySelectorAll('td')[2].querySelector('span')).toBeNull()
    expect(
      doc
        .querySelectorAll('td')[3]
        .querySelector('span[data-math-latex]')
        .getAttribute('data-math-latex')
    ).toBe('" onclick="alert(2)')
  })
})
