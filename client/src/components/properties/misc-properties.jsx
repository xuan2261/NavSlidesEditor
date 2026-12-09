import { useRef, useState } from 'react'
import { ColorPicker } from '../../components/ui'
import { clampNumber } from '../../utils/number-input'
import IconGallery, { IconSvgPreview } from '../IconGallery'
import GameProperties from './game-properties.jsx'
import FocusedAuthoringTextInput from './focused-authoring-text-input'
import DrawingPathProperties from './drawing-path-properties'
import { useUiTranslation } from '../../i18n/ui-locale'

const CONTROL_INPUT_CLASS =
  'w-full min-h-8 rounded-md border border-border bg-card px-2 py-1 text-xs text-text-primary focus:border-focus focus:outline-none focus:ring-2 focus:ring-focus/25'
const SECONDARY_BUTTON_CLASS =
  'inline-flex min-h-8 items-center rounded-md border border-border bg-card px-3 py-1.5 text-text-primary hover:border-border-strong hover:bg-hover'

function IconElementProperties({ element, onUpdate }) {
  const { t } = useUiTranslation()
  const [showIconGallery, setShowIconGallery] = useState(false)
  const triggerRef = useRef(null)

  return (
    <div className="mb-2.5">
      <div className="grid grid-cols-2 gap-2 mb-2">
        <div>
          <div className="text-[11px] text-text-muted mb-0.5">{t('common.color')}</div>
          <ColorPicker
            aria-label={t('properties.misc.iconColorAria')}
            value={element.iconColor || '#ffffff'}
            onChange={(e) => onUpdate({ iconColor: e.target.value })}
            className="w-full h-7 border border-border rounded cursor-pointer"
          />
        </div>
        <div>
          <div className="text-[11px] text-text-muted mb-0.5">{t('properties.misc.stroke')}</div>
          <input
            aria-label={t('properties.misc.iconStrokeAria')}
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
        {t('properties.misc.iconName')}{' '}
        <span className="text-text-primary">{element.iconName || 'Star'}</span>
      </div>
      <button
        type="button"
        ref={triggerRef}
        data-testid="prop-icon-change"
        className={`${SECONDARY_BUTTON_CLASS} w-full justify-center gap-2 text-xs`}
        onClick={() => setShowIconGallery((visible) => !visible)}
      >
        <IconSvgPreview name={element.iconName || 'Star'} size={14} />
        {t('properties.misc.changeIcon')}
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
  const { t } = useUiTranslation()
  const type = element.type

  if (type === 'game') {
    return (
      <GameProperties
        element={element}
        onUpdate={onUpdate}
        onDelete={onDelete}
        variables={variables}
      />
    )
  }

  if (type === 'html') {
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
            ? t('properties.misc.editNeuralNet')
            : isMermaid
              ? t('properties.misc.editMermaid')
              : t('properties.misc.editHtmlD3')}
        </button>
        <p className="text-[11px] text-text-muted">
          {isNeuralNet ? t('properties.misc.neuralNetHint') : t('properties.misc.codeEditorHint')}
        </p>
      </div>
    )
  }

  if (type === 'latex')
    return (
      <div className="mb-2.5">
        <div className="grid grid-cols-2 gap-2 mb-2">
          <div>
            <div className="text-[11px] text-text-muted mb-0.5">{t('common.fontSize')}</div>
            <FocusedAuthoringTextInput
              key={`${element.id}-latex-font`}
              primitive="input"
              data-testid="prop-latex-font-size"
              aria-label={t('properties.misc.latexFontSizeAria')}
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
            <div className="text-[11px] text-text-muted mb-0.5">{t('common.color')}</div>
            <ColorPicker
              data-testid="prop-latex-text-color"
              aria-label={t('properties.misc.latexTextColorAria')}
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
          {t('properties.misc.editLatex')}
        </button>
        <p className="text-[11px] text-text-muted">{t('properties.misc.openEditorHint')}</p>
      </div>
    )

  if (type === 'markdown')
    return (
      <div className="mb-2.5">
        <div className="text-[11px] text-text-muted mb-1">
          {t('properties.misc.markdownContent')}
        </div>
        <textarea
          data-testid="prop-markdown-content"
          aria-label={t('properties.misc.markdownContentAria')}
          value={element.content || ''}
          onChange={(e) => onUpdate({ content: e.target.value })}
          className="w-full min-h-[120px] bg-hover border border-border text-text-primary px-2 py-1.5 rounded text-[11px] font-mono resize-y box-border"
          spellCheck={false}
        />
        <div className="grid grid-cols-2 gap-2 mt-2">
          <div>
            <div className="text-[11px] text-text-muted mb-0.5">
              {t('properties.shape.textColor')}
            </div>
            <ColorPicker
              data-testid="prop-markdown-text-color"
              aria-label={t('properties.misc.markdownTextColorAria')}
              className="w-full h-8 border border-border rounded cursor-pointer"
              value={element.textColor || '#ffffff'}
              onChange={(e) => onUpdate({ textColor: e.target.value })}
            />
          </div>
          <div>
            <div className="text-[11px] text-text-muted mb-0.5">{t('common.fontSize')}</div>
            <FocusedAuthoringTextInput
              key={`${element.id}-markdown-font`}
              primitive="input"
              data-testid="prop-markdown-font-size"
              aria-label={t('properties.misc.markdownFontSizeAria')}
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

  if (type === 'callout')
    return (
      <div className="mb-2.5">
        <div className="grid grid-cols-2 gap-2 mb-2">
          {[
            [t('properties.misc.calloutNumber'), 'calloutNumber', 1, 'number', { min: 1, max: 99 }],
            [t('common.fontSize'), 'fontSize', 16, 'number', { min: 8, max: 48 }],
          ].map(([l, k, d, inputType, extra]) => {
            const Control = k === 'fontSize' ? FocusedAuthoringTextInput : 'input'
            return (
              <div key={k}>
                <div className="text-[11px] text-text-muted mb-0.5">{l}</div>
                <Control
                  key={element.id}
                  {...(k === 'fontSize' ? { primitive: 'input' } : {})}
                  aria-label={t('properties.misc.calloutFieldAria', { label: l })}
                  className={CONTROL_INPUT_CLASS}
                  type={inputType}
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
            [t('properties.misc.calloutBgColor'), 'calloutColor', '#ef4444'],
            [t('properties.shape.textColor'), 'calloutTextColor', '#ffffff'],
          ].map(([l, k, d]) => (
            <div key={k}>
              <div className="text-[11px] text-text-muted mb-0.5">{l}</div>
              <ColorPicker
                aria-label={t('properties.misc.calloutFieldAria', { label: l })}
                value={element[k] || d}
                onChange={(e) => onUpdate({ [k]: e.target.value })}
                className="w-full h-7 border border-border rounded cursor-pointer"
              />
            </div>
          ))}
        </div>
      </div>
    )

  if (type === 'icon') return <IconElementProperties element={element} onUpdate={onUpdate} />

  if (type === 'qrcode')
    return (
      <div className="mb-2.5">
        <div className="text-[11px] text-text-muted mb-1">{t('properties.misc.qrData')}</div>
        <input
          aria-label={t('properties.misc.qrDataAria')}
          className={`${CONTROL_INPUT_CLASS} mb-2`}
          type="text"
          value={element.qrData || ''}
          onChange={(e) => onUpdate({ qrData: e.target.value })}
          placeholder="https://example.com"
        />
        <div className="grid grid-cols-2 gap-2 mb-2">
          {[
            [t('properties.misc.qrForeground'), 'qrColor', '#000000'],
            [t('properties.misc.qrBackground'), 'qrBgColor', '#ffffff'],
          ].map(([l, k, d]) => (
            <div key={k}>
              <div className="text-[11px] text-text-muted mb-0.5">{l}</div>
              <ColorPicker
                aria-label={t('properties.misc.qrColorAria', { label: l })}
                value={element[k] || d}
                onChange={(e) => onUpdate({ [k]: e.target.value })}
                className="w-full h-8 border border-border rounded cursor-pointer"
              />
            </div>
          ))}
        </div>
        <div className="text-[11px] text-text-muted mb-1">{t('properties.misc.qrEcc')}</div>
        <select
          aria-label={t('properties.misc.qrEccAria')}
          className={`${CONTROL_INPUT_CLASS} mb-2 px-1.5 py-1`}
          value={element.qrErrorLevel || 'M'}
          onChange={(e) => onUpdate({ qrErrorLevel: e.target.value })}
        >
          <option value="L">{t('properties.misc.qrEccL')}</option>
          <option value="M">{t('properties.misc.qrEccM')}</option>
          <option value="Q">{t('properties.misc.qrEccQ')}</option>
          <option value="H">{t('properties.misc.qrEccH')}</option>
        </select>
      </div>
    )

  if (type === 'drawing')
    return (
      <div className="mb-2.5">
        <DrawingPathProperties key={element.id} element={element} onUpdate={onUpdate} />
        <div className="grid grid-cols-[1fr_80px] gap-2 mb-2">
          <div>
            <div className="text-[11px] text-text-muted mb-0.5">
              {t('properties.shape.strokeColor')}
            </div>
            <ColorPicker
              aria-label={t('properties.misc.drawingStrokeColorAria')}
              disabled={element.locked === true}
              value={element.strokeColor || '#ffffff'}
              onChange={(e) => onUpdate({ strokeColor: e.target.value })}
              className="w-full h-7 border border-border rounded cursor-pointer"
            />
          </div>
          <div>
            <div className="text-[11px] text-text-muted mb-0.5">{t('common.width')}</div>
            <input
              aria-label={t('properties.misc.drawingStrokeWidthAria')}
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
        <div className="text-[10px] text-text-muted">
          {t('properties.misc.drawingPathCount', { count: (element.paths || []).length })}
        </div>
      </div>
    )

  if (type === 'line')
    return (
      <div className="mb-2.5">
        <div className="grid grid-cols-[1fr_80px] gap-2 mb-2">
          <div>
            <div className="text-[11px] text-text-muted mb-0.5">
              {t('properties.shape.strokeColor')}
            </div>
            <ColorPicker
              aria-label={t('properties.misc.lineStrokeColorAria')}
              value={element.stroke || '#ffffff'}
              onChange={(e) => onUpdate({ stroke: e.target.value })}
              className="w-full h-7 border border-border rounded cursor-pointer"
            />
          </div>
          <div>
            <div className="text-[11px] text-text-muted mb-0.5">{t('common.width')}</div>
            <input
              aria-label={t('properties.misc.lineStrokeWidthAria')}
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
            [t('properties.shape.start'), 'arrowStart'],
            [t('properties.shape.end'), 'arrowEnd'],
          ].map(([l, k]) => (
            <div key={k}>
              <div className="text-[11px] text-text-muted mb-0.5">{l}</div>
              <select
                aria-label={t('properties.misc.lineMarkerAria', { side: l.toLowerCase() })}
                className={`${CONTROL_INPUT_CLASS} px-1.5 py-1`}
                value={element[k] || 'none'}
                onChange={(e) => onUpdate({ [k]: e.target.value })}
              >
                {['none', 'arrow', 'diamond', 'circle', 'square'].map((v) => (
                  <option key={v} value={v}>
                    {t(`properties.shape.markers.${v}`)}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>
        <div className="mb-2">
          <div className="text-[11px] text-text-muted mb-0.5">
            {t('properties.misc.dashPattern')}
          </div>
          <select
            aria-label={t('properties.misc.dashPatternAria')}
            className={`${CONTROL_INPUT_CLASS} px-1.5 py-1`}
            value={element.dashArray || ''}
            onChange={(e) => onUpdate({ dashArray: e.target.value })}
          >
            <option value="">{t('common.solid')}</option>
            <option value="8 4">{t('common.dashed')}</option>
            <option value="2 4">{t('common.dotted')}</option>
            <option value="12 4 4 4">{t('common.dashDot')}</option>
          </select>
        </div>
      </div>
    )

  if (type === 'svg')
    return (
      <div className="mb-2.5">
        <div className="grid grid-cols-2 gap-2 mb-2">
          {[
            [t('properties.misc.fillOverride'), 'fillOverride', '#6366f1'],
            [t('properties.misc.strokeOverride'), 'strokeOverride', '#ffffff'],
          ].map(([l, k, d]) => (
            <div key={k}>
              <div className="text-[11px] text-text-muted mb-0.5">{l}</div>
              <ColorPicker
                aria-label={t('properties.misc.svgOverrideAria', { label: l })}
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
          {t('properties.misc.resetOverrides')}
        </button>
        <div className="text-[11px] text-text-muted mb-0.5">{t('properties.misc.svgMarkup')}</div>
        <textarea
          aria-label={t('properties.misc.svgMarkupAria')}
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
