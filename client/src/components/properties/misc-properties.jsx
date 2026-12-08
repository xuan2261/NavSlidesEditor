import { useRef, useState } from 'react'
import { ColorPicker } from '../../components/ui'
import { clampNumber } from '../../utils/number-input'
import IconGallery, { IconSvgPreview } from '../IconGallery'
import GameProperties from './game-properties.jsx'
import FocusedAuthoringTextInput from './focused-authoring-text-input'
import DrawingPathProperties from './drawing-path-properties'

const CONTROL_INPUT_CLASS =
  'w-full min-h-8 rounded-md border border-border bg-card px-2 py-1 text-xs text-text-primary focus:border-focus focus:outline-none focus:ring-2 focus:ring-focus/25'
const SECONDARY_BUTTON_CLASS =
  'inline-flex min-h-8 items-center rounded-md border border-border bg-card px-3 py-1.5 text-text-primary hover:border-border-strong hover:bg-hover'

function IconElementProperties({ element, onUpdate }) {
  const [showIconGallery, setShowIconGallery] = useState(false)
  const triggerRef = useRef(null)

  return (
    <div className="mb-2.5">
      <div className="grid grid-cols-2 gap-2 mb-2">
        <div>
          <div className="text-[11px] text-text-muted mb-0.5">Color</div>
          <ColorPicker
            aria-label="Icon color"
            value={element.iconColor || '#ffffff'}
            onChange={(e) => onUpdate({ iconColor: e.target.value })}
            className="w-full h-7 border border-border rounded cursor-pointer"
          />
        </div>
        <div>
          <div className="text-[11px] text-text-muted mb-0.5">Stroke</div>
          <input
            aria-label="Icon stroke width"
            className={CONTROL_INPUT_CLASS}
            type="number"
            min="0.5"
            max="4"
            step="0.5"
            value={element.iconStrokeWidth || 2}
            onChange={(e) => {
              const value = clampNumber(e.target.value, 0.5, 4, null)
              if (value === null) return
              onUpdate({ iconStrokeWidth: value })
            }}
          />
        </div>
      </div>
      <div className="text-[11px] text-text-muted mb-1">
        Icon: <span className="text-text-primary">{element.iconName || 'Star'}</span>
      </div>
      <button
        type="button"
        ref={triggerRef}
        data-testid="prop-icon-change"
        className={`${SECONDARY_BUTTON_CLASS} w-full justify-center gap-2 text-xs`}
        onClick={() => setShowIconGallery((visible) => !visible)}
      >
        <IconSvgPreview name={element.iconName || 'Star'} size={14} />
        Change Icon
      </button>
      {showIconGallery && (
        <IconGallery
          open={showIconGallery}
          anchorRef={triggerRef}
          onSelect={(name) => onUpdate({ iconName: name })}
          onClose={() => setShowIconGallery(false)}
        />
      )}
    </div>
  )
}

/**
 * Misc element properties: callout, icon, qrcode, drawing, line/arrow, svg, html, latex, markdown, game.
 */
export default function MiscProperties({
  element,
  onUpdate,
  onDelete,
  onEditHtml,
  onEditLatex,
  variables,
}) {
  const t = element.type

  if (t === 'game') {
    return (
      <GameProperties
        element={element}
        onUpdate={onUpdate}
        onDelete={onDelete}
        variables={variables}
      />
    )
  }

  if (t === 'html') {
    const isNeuralNet = element.embedKind === 'neural-net'
    const isMermaid = element.embedKind === 'mermaid'
    return (
      <div className="mb-2.5">
        <button
          data-testid="prop-html-edit"
          className={`${SECONDARY_BUTTON_CLASS} mb-1.5 w-full justify-center text-xs`}
          onClick={onEditHtml}
        >
          {isNeuralNet
            ? 'Edit Neural Network'
            : isMermaid
              ? 'Edit Mermaid Diagram'
              : 'Edit HTML / D3 Code'}
        </button>
        <p className="text-[11px] text-text-muted">
          {isNeuralNet
            ? 'Double-click element to open neural network editor'
            : 'Double-click element to open code editor'}
        </p>
      </div>
    )
  }

  if (t === 'latex')
    return (
      <div className="mb-2.5">
        <div className="grid grid-cols-2 gap-2 mb-2">
          <div>
            <div className="text-[11px] text-text-muted mb-0.5">Font Size</div>
            <FocusedAuthoringTextInput
              key={`${element.id}-latex-font`}
              primitive="input"
              data-testid="prop-latex-font-size"
              aria-label="LaTeX font size"
              className={CONTROL_INPUT_CLASS}
              type="number"
              min="8"
              max="96"
              value={element.fontSize || 16}
              onChange={(e) => {
                const value = clampNumber(e.target.value, 8, 96, null)
                if (value === null) return
                onUpdate({ fontSize: value })
              }}
            />
          </div>
          <div>
            <div className="text-[11px] text-text-muted mb-0.5">Color</div>
            <ColorPicker
              data-testid="prop-latex-text-color"
              aria-label="LaTeX text color"
              value={element.textColor || '#ffffff'}
              onChange={(e) => onUpdate({ textColor: e.target.value })}
              className="w-full h-7 border border-border rounded cursor-pointer"
            />
          </div>
        </div>
        <button
          data-testid="prop-latex-edit"
          className={`${SECONDARY_BUTTON_CLASS} mb-1.5 w-full justify-center text-xs`}
          onClick={onEditLatex}
        >
          Edit LaTeX / TikZ
        </button>
        <p className="text-[11px] text-text-muted">Double-click element to open editor</p>
      </div>
    )

  if (t === 'markdown')
    return (
      <div className="mb-2.5">
        <div className="text-[11px] text-text-muted mb-1">Markdown Content</div>
        <textarea
          data-testid="prop-markdown-content"
          aria-label="Markdown content"
          value={element.content || ''}
          onChange={(e) => onUpdate({ content: e.target.value })}
          className="w-full min-h-[120px] bg-hover border border-border text-text-primary px-2 py-1.5 rounded text-[11px] font-mono resize-y box-border"
          spellCheck={false}
        />
        <div className="grid grid-cols-2 gap-2 mt-2">
          <div>
            <div className="text-[11px] text-text-muted mb-0.5">Text Color</div>
            <ColorPicker
              data-testid="prop-markdown-text-color"
              aria-label="Markdown text color"
              className="w-full h-8 border border-border rounded cursor-pointer"
              value={element.textColor || '#ffffff'}
              onChange={(e) => onUpdate({ textColor: e.target.value })}
            />
          </div>
          <div>
            <div className="text-[11px] text-text-muted mb-0.5">Font Size</div>
            <FocusedAuthoringTextInput
              key={`${element.id}-markdown-font`}
              primitive="input"
              data-testid="prop-markdown-font-size"
              aria-label="Markdown font size"
              className={CONTROL_INPUT_CLASS}
              type="number"
              min={8}
              max={120}
              value={element.fontSize || 18}
              onChange={(e) => {
                const value = clampNumber(e.target.value, 8, 120, null)
                if (value === null) return
                onUpdate({ fontSize: value })
              }}
            />
          </div>
        </div>
      </div>
    )

  if (t === 'callout')
    return (
      <div className="mb-2.5">
        <div className="grid grid-cols-2 gap-2 mb-2">
          {[
            ['Number', 'calloutNumber', 1, 'number', { min: 1, max: 99 }],
            ['Font Size', 'fontSize', 16, 'number', { min: 8, max: 48 }],
          ].map(([l, k, d, type, extra]) => {
            const Control = k === 'fontSize' ? FocusedAuthoringTextInput : 'input'
            return (
              <div key={k}>
                <div className="text-[11px] text-text-muted mb-0.5">{l}</div>
                <Control
                  key={element.id}
                  {...(k === 'fontSize' ? { primitive: 'input' } : {})}
                  aria-label={`Callout ${l}`}
                  className={CONTROL_INPUT_CLASS}
                  type={type}
                  {...extra}
                  value={element[k] || d}
                  onChange={(e) => {
                    const min = extra?.min ?? null
                    const max = extra?.max ?? null
                    const value = clampNumber(e.target.value, min, max, null)
                    if (value === null) return
                    onUpdate({ [k]: value })
                  }}
                />
              </div>
            )
          })}
          {[
            ['BG Color', 'calloutColor', '#ef4444'],
            ['Text Color', 'calloutTextColor', '#ffffff'],
          ].map(([l, k, d]) => (
            <div key={k}>
              <div className="text-[11px] text-text-muted mb-0.5">{l}</div>
              <ColorPicker
                aria-label={`Callout ${l}`}
                value={element[k] || d}
                onChange={(e) => onUpdate({ [k]: e.target.value })}
                className="w-full h-7 border border-border rounded cursor-pointer"
              />
            </div>
          ))}
        </div>
      </div>
    )

  if (t === 'icon') return <IconElementProperties element={element} onUpdate={onUpdate} />

  if (t === 'qrcode')
    return (
      <div className="mb-2.5">
        <div className="text-[11px] text-text-muted mb-1">QR Data / URL</div>
        <input
          aria-label="QR code data or URL"
          className={`${CONTROL_INPUT_CLASS} mb-2`}
          type="text"
          value={element.qrData || ''}
          onChange={(e) => onUpdate({ qrData: e.target.value })}
          placeholder="https://example.com"
        />
        <div className="grid grid-cols-2 gap-2 mb-2">
          {[
            ['Foreground', 'qrColor', '#000000'],
            ['Background', 'qrBgColor', '#ffffff'],
          ].map(([l, k, d]) => (
            <div key={k}>
              <div className="text-[11px] text-text-muted mb-0.5">{l}</div>
              <ColorPicker
                aria-label={`QR code ${l} color`}
                value={element[k] || d}
                onChange={(e) => onUpdate({ [k]: e.target.value })}
                className="w-full h-8 border border-border rounded cursor-pointer"
              />
            </div>
          ))}
        </div>
        <div className="text-[11px] text-text-muted mb-1">Error Correction Level</div>
        <select
          aria-label="QR code error correction level"
          className={`${CONTROL_INPUT_CLASS} mb-2 px-1.5 py-1`}
          value={element.qrErrorLevel || 'M'}
          onChange={(e) => onUpdate({ qrErrorLevel: e.target.value })}
        >
          <option value="L">L - Low (7%)</option>
          <option value="M">M - Medium (15%)</option>
          <option value="Q">Q - Quartile (25%)</option>
          <option value="H">H - High (30%)</option>
        </select>
      </div>
    )

  if (t === 'drawing')
    return (
      <div className="mb-2.5">
        <DrawingPathProperties key={element.id} element={element} onUpdate={onUpdate} />
        <div className="grid grid-cols-[1fr_80px] gap-2 mb-2">
          <div>
            <div className="text-[11px] text-text-muted mb-0.5">Stroke Color</div>
            <ColorPicker
              aria-label="Drawing stroke color"
              disabled={element.locked === true}
              value={element.strokeColor || '#ffffff'}
              onChange={(e) => onUpdate({ strokeColor: e.target.value })}
              className="w-full h-7 border border-border rounded cursor-pointer"
            />
          </div>
          <div>
            <div className="text-[11px] text-text-muted mb-0.5">Width</div>
            <input
              aria-label="Drawing stroke width"
              disabled={element.locked === true}
              className={CONTROL_INPUT_CLASS}
              type="number"
              min="1"
              max="20"
              value={element.strokeWidth || 3}
              onChange={(e) => {
                const value = clampNumber(e.target.value, 1, 20, null)
                if (value === null) return
                onUpdate({ strokeWidth: value })
              }}
            />
          </div>
        </div>
        <div className="text-[10px] text-text-muted">{(element.paths || []).length} path(s)</div>
      </div>
    )

  if (t === 'line')
    return (
      <div className="mb-2.5">
        <div className="grid grid-cols-[1fr_80px] gap-2 mb-2">
          <div>
            <div className="text-[11px] text-text-muted mb-0.5">Stroke Color</div>
            <ColorPicker
              aria-label="Line stroke color"
              value={element.stroke || '#ffffff'}
              onChange={(e) => onUpdate({ stroke: e.target.value })}
              className="w-full h-7 border border-border rounded cursor-pointer"
            />
          </div>
          <div>
            <div className="text-[11px] text-text-muted mb-0.5">Width</div>
            <input
              aria-label="Line stroke width"
              className={CONTROL_INPUT_CLASS}
              type="number"
              min="1"
              max="20"
              value={element.strokeWidth || 2}
              onChange={(e) => {
                const value = clampNumber(e.target.value, 1, 20, null)
                if (value === null) return
                onUpdate({ strokeWidth: value })
              }}
            />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2 mb-2">
          {[
            ['Start', 'arrowStart'],
            ['End', 'arrowEnd'],
          ].map(([l, k]) => (
            <div key={k}>
              <div className="text-[11px] text-text-muted mb-0.5">{l}</div>
              <select
                aria-label={`Line ${l.toLowerCase()} marker`}
                className={`${CONTROL_INPUT_CLASS} px-1.5 py-1`}
                value={element[k] || 'none'}
                onChange={(e) => onUpdate({ [k]: e.target.value })}
              >
                {['none', 'arrow', 'diamond', 'circle', 'square'].map((v) => (
                  <option key={v} value={v}>
                    {v.charAt(0).toUpperCase() + v.slice(1)}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>
        <div className="mb-2">
          <div className="text-[11px] text-text-muted mb-0.5">Dash Pattern</div>
          <select
            aria-label="Line dash pattern"
            className={`${CONTROL_INPUT_CLASS} px-1.5 py-1`}
            value={element.dashArray || ''}
            onChange={(e) => onUpdate({ dashArray: e.target.value })}
          >
            <option value="">Solid</option>
            <option value="8 4">Dashed</option>
            <option value="2 4">Dotted</option>
            <option value="12 4 4 4">Dash-dot</option>
          </select>
        </div>
      </div>
    )

  if (t === 'svg')
    return (
      <div className="mb-2.5">
        <div className="grid grid-cols-2 gap-2 mb-2">
          {[
            ['Fill Override', 'fillOverride', '#6366f1'],
            ['Stroke Override', 'strokeOverride', '#ffffff'],
          ].map(([l, k, d]) => (
            <div key={k}>
              <div className="text-[11px] text-text-muted mb-0.5">{l}</div>
              <ColorPicker
                aria-label={`SVG ${l}`}
                value={element[k] || d}
                onChange={(e) => onUpdate({ [k]: e.target.value })}
                className="w-full h-7 border border-border rounded cursor-pointer"
              />
            </div>
          ))}
        </div>
        <button
          className={`${SECONDARY_BUTTON_CLASS} mb-1 w-full justify-center px-2 py-1 text-[11px]`}
          onClick={() => onUpdate({ fillOverride: null, strokeOverride: null })}
        >
          Reset Overrides
        </button>
        <div className="text-[11px] text-text-muted mb-0.5">SVG Markup</div>
        <textarea
          aria-label="SVG markup"
          data-testid="prop-svg-content"
          value={element.content || ''}
          onChange={(e) => onUpdate({ content: e.target.value })}
          className="w-full min-h-[100px] bg-hover border border-border text-text-primary px-2 py-1.5 rounded text-[11px] font-mono resize-y box-border"
          spellCheck={false}
          placeholder="<svg>...</svg>"
        />
      </div>
    )

  return null
}
