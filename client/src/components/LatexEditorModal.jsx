import { useState, useEffect, useRef } from 'react'
import katex from 'katex'
import { normalizeLatexForRender } from 'revealjs-shared'
import { Button, useModalFocusTrap } from '../components/ui'
import { isBackdropClick } from '../lib/utils'
import LatexSymbolPalette from './latex-symbol-palette'
import { generateLatexIframeHtml } from './canvas/element-renderers/latex-element-renderer'

function getLatexError(content, hasTikz) {
  const normalized = normalizeLatexForRender(content)
  if (hasTikz || !normalized.trim()) return ''
  try {
    katex.renderToString(normalized, { displayMode: true, throwOnError: true })
    return ''
  } catch (error) {
    return `Check LaTeX syntax: ${error.message}`
  }
}

export default function LatexEditorModal({ state, onChange, onApply, onCancel }) {
  const [isOpen, setIsOpen] = useState(true)
  const textareaRef = useRef(null)
  const { dialogRef, handleFocusTrapKeyDown } = useModalFocusTrap({ autoFocus: false })

  const handleClose = () => {
    setIsOpen(false)
    onCancel()
  }

  useEffect(() => {
    const handler = (e) => {
      if (e.key === 'Escape') handleClose()
    }
    document.addEventListener('keydown', handler)
    return () => document.removeEventListener('keydown', handler)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (!isOpen) return null

  const content = state.content || ''
  const hasTikz = /\\begin\{tikzpicture\}/.test(content)
  const parseError = getLatexError(content, hasTikz)
  const previewSrcDoc = generateLatexIframeHtml(content, {
    fontSize: state.fontSize,
    textColor: state.textColor,
    fontColor: state.fontColor,
    katexScale: 1.6,
  })

  const insertLatex = (value) => {
    const textarea = textareaRef.current
    const start = textarea?.selectionStart ?? content.length
    const end = textarea?.selectionEnd ?? start
    const next = content.slice(0, start) + value + content.slice(end)
    onChange({ ...state, content: next })
    requestAnimationFrame(() => {
      if (!textarea) return
      textarea.focus()
      textarea.selectionStart = textarea.selectionEnd = start + value.length
    })
  }

  return (
    <div
      className="fixed inset-0 z-[10000] bg-black/75 flex items-center justify-center"
      onClick={(event) => {
        if (isBackdropClick(event)) handleClose()
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="latex-editor-modal-title"
      aria-describedby="latex-editor-helper latex-parse-feedback"
      ref={dialogRef}
      onKeyDown={handleFocusTrapKeyDown}
    >
      <div
        className="bg-card border border-border rounded-xl w-[78vw] max-w-[960px] h-[78vh] flex flex-col shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="px-4 py-3 border-b border-border flex justify-between items-center shrink-0 gap-3">
          <h2 id="latex-editor-modal-title" className="font-semibold text-sm">
            LaTeX / TikZ
          </h2>
          <span id="latex-editor-helper" className="text-xs text-text-muted">
            Supports KaTeX math and TikZ diagrams. TikZ diagrams use TikZJax and may require network
            access in exported HTML.
          </span>
          <div className="flex gap-2 ml-auto">
            <Button variant="secondary" className="text-xs" onClick={onCancel}>
              Cancel
            </Button>
            <Button variant="primary" className="text-xs" onClick={onApply}>
              Apply
            </Button>
          </div>
        </div>
        <div className="flex flex-1 overflow-hidden">
          <LatexSymbolPalette onInsert={insertLatex} />
          <div className="flex-1 flex flex-col">
            <textarea
              ref={textareaRef}
              aria-label="LaTeX source"
              value={state.content}
              onChange={(e) => onChange({ ...state, content: e.target.value })}
              className="flex-1 bg-[#0d0d1a] text-[#e2e8f0] font-mono text-[13px] p-4 md:p-5 border-none outline-none resize-none leading-relaxed border-r border-border"
              style={{ tabSize: 2 }}
              spellCheck={false}
              autoFocus
              onKeyDown={(e) => {
                if (e.key === 'Tab' && (e.ctrlKey || e.metaKey)) {
                  e.preventDefault()
                  const { selectionStart: s, selectionEnd: end, value } = e.target
                  const next = value.substring(0, s) + '  ' + value.substring(end)
                  e.target.value = next
                  onChange({ ...state, content: next })
                  requestAnimationFrame(() => {
                    e.target.selectionStart = e.target.selectionEnd = s + 2
                  })
                }
              }}
            />
            <div
              data-testid="latex-parse-feedback"
              id="latex-parse-feedback"
              role={parseError ? 'alert' : 'status'}
              aria-live="polite"
              className={`px-4 py-2 text-xs border-t border-border ${parseError ? 'text-red-300 bg-red-950/40' : 'text-text-muted bg-card'}`}
            >
              {parseError || (hasTikz ? 'TikZ preview uses TikZJax.' : 'LaTeX syntax looks valid.')}
            </div>
          </div>
          <div className="flex-1 bg-[#1a1a2e] flex items-center justify-center overflow-auto p-4 rounded-br-xl">
            <iframe
              key={state.content}
              srcDoc={previewSrcDoc}
              className="w-full h-full border-none bg-transparent"
              sandbox="allow-scripts"
              title="LaTeX Preview"
            />
          </div>
        </div>
      </div>
    </div>
  )
}
