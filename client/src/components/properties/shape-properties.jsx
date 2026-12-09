import { useId } from 'react'
import { Input, Select, ColorPicker } from '../../components/ui'
import { clampNumber } from '../../utils/number-input'
import { computeMixedValues } from '../../utils/selection-mixed-values'
import MixedValueNotice from './mixed-value-notice'
import ShapeKindControl from './shape-kind-control'
import ShapeRichLabelEditor from './shape-rich-label-editor'
import FocusedAuthoringTextInput from './focused-authoring-text-input'
import GeometryProperties from './geometry-properties'
import geometryRecords from 'revealjs-shared/src/pptx-geometry-style-records.js'
import { resolveSemanticText } from '../../utils/pptx-semantic-text-bridge'
import { semanticInstance } from 'revealjs-shared/src/pptx-semantic-records.js'
import { useUiTranslation } from '../../i18n/ui-locale'
import { getLocalizedConnectionAnchorLabel } from '../../i18n/catalog-labels'
/**
 * Shape and Line specific properties.
 */

const CONNECTION_ANCHORS = [
  ['center', 'Center'],
  ['n', 'Top'],
  ['ne', 'Top right'],
  ['e', 'Right'],
  ['se', 'Bottom right'],
  ['s', 'Bottom'],
  ['sw', 'Bottom left'],
  ['w', 'Left'],
  ['nw', 'Top left'],
]

function connectionPatch(connections, endpointName, change) {
  const next = { ...(connections || {}) }
  if (!change) delete next[endpointName]
  else next[endpointName] = change
  return next
}

export default function ShapeProperties({
  element,
  onUpdate,
  elements,
  selectedElementIds,
  slideLocked = false,
  pptxSemantic,
}) {
  const { t } = useUiTranslation()
  const isLine = element.type === 'line'
  const canonicalLabel = resolveSemanticText({ pptxSemantic }, element)
  const mixedId = useId()
  const selectionIds = selectedElementIds || [element.id]
  const canonicalGeometrySelected = (elements || [element]).some((candidate) => {
    const instance = semanticInstance(pptxSemantic, candidate.pptxInstanceId)
    return (
      selectionIds.includes(candidate.id) &&
      instance &&
      [1, 2].includes(
        geometryRecords.geometryProvider(pptxSemantic, instance).geometry?.schemaVersion
      )
    )
  })
  const richLabelSelected = (elements || [element]).some(
    (candidate) =>
      selectionIds.includes(candidate.id) && candidate.type === 'shape' && candidate.textHtml
  )
  const mixed = computeMixedValues(elements || [], selectedElementIds || [], [
    'opacity',
    'fill',
    'stroke',
    'textColor',
  ])
  const mixedDescription = (key) => (mixed[key]?.isMixed ? `${mixedId}-${key}` : undefined)
  const mixedNotice = (key, label, value) => (
    <MixedValueNotice
      id={`${mixedId}-${key}`}
      isMixed={mixed[key]?.isMixed}
      label={label}
      onApply={() => onUpdate({ [key]: value })}
    />
  )

  return (
    <>
      <GeometryProperties
        element={element}
        pptxSemantic={pptxSemantic}
        onUpdate={onUpdate}
        slideLocked={slideLocked}
        selectedElementIds={selectedElementIds}
      />
      {!canonicalGeometrySelected && (
        <ShapeKindControl
          element={element}
          elements={elements}
          selectedElementIds={selectedElementIds}
          onUpdate={onUpdate}
        />
      )}
      <div className={`grid ${isLine ? 'grid-cols-1' : 'grid-cols-2'} gap-2 mb-2.5`}>
        {!isLine && (
          <div className="flex flex-col gap-1">
            <div className="text-[11px] text-text-muted">{t('properties.shape.fill')}</div>
            <ColorPicker
              data-testid="prop-shape-fill"
              aria-label={t('properties.shape.shapeFillColor')}
              aria-describedby={mixedDescription('fill')}
              data-mixed={mixed.fill?.isMixed ? 'true' : undefined}
              className="w-full h-8 border border-border rounded cursor-pointer shrink-0"
              value={element.fill || '#6366f1'}
              onChange={(e) => onUpdate({ fill: e.target.value })}
            />
            {mixedNotice('fill', t('properties.shape.shapeFillNotice'), element.fill || '#6366f1')}
          </div>
        )}
        <div className="flex flex-col gap-1">
          <div className="text-[11px] text-text-muted">{t('properties.shape.strokeColor')}</div>
          <ColorPicker
            data-testid="prop-shape-stroke"
            aria-label={
              isLine ? t('properties.shape.lineColor') : t('properties.shape.shapeStrokeColor')
            }
            aria-describedby={mixedDescription('stroke')}
            data-mixed={mixed.stroke?.isMixed ? 'true' : undefined}
            className="w-full h-8 border border-border rounded cursor-pointer shrink-0"
            value={element.stroke === 'none' || !element.stroke ? '#ffffff' : element.stroke}
            onChange={(e) => onUpdate({ stroke: e.target.value })}
          />
          {mixedNotice(
            'stroke',
            isLine
              ? t('properties.shape.lineColorNotice')
              : t('properties.shape.shapeStrokeNotice'),
            element.stroke || 'none'
          )}
        </div>
      </div>

      <div className="mb-2.5">
        <div className="text-[11px] text-text-muted mb-1">
          {t('properties.shape.strokeWidth', { width: element.strokeWidth || (isLine ? 2 : 0) })}
        </div>
        <input
          data-testid="prop-shape-stroke-width"
          aria-label={
            isLine
              ? t('properties.shape.lineWidthAria')
              : t('properties.shape.shapeStrokeWidthAria')
          }
          type="range"
          className="w-full accent-accent"
          min={isLine ? '1' : '0'}
          max="20"
          value={element.strokeWidth || (isLine ? 2 : 0)}
          onChange={(e) => {
            const value = clampNumber(e.target.value, isLine ? 1 : 0, 20, null)
            if (value === null) return
            onUpdate({ strokeWidth: value })
          }}
        />
      </div>

      {isLine && (
        <>
          <div className="flex flex-col gap-1 mb-2.5">
            <div className="text-[11px] text-text-muted">{t('properties.shape.lineStyle')}</div>
            <Select
              aria-label={t('properties.shape.lineStyleAria')}
              className="w-full bg-card border border-border text-text-primary px-2.5 py-1.5 rounded-sm text-xs transition-colors focus:outline-none focus:border-accent placeholder:text-text-muted"
              value={element.dashArray || ''}
              onChange={(e) => onUpdate({ dashArray: e.target.value })}
            >
              <option value="">{t('common.solid')}</option>
              <option value="5,5">{t('common.dashed')}</option>
              <option value="10,5">{t('common.longDashed')}</option>
              <option value="2,4">{t('common.dotted')}</option>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-2 mb-2.5">
            <div className="flex flex-col gap-1">
              <div className="text-[11px] text-text-muted">{t('properties.shape.startMarker')}</div>
              <Select
                aria-label={t('properties.shape.startMarkerAria')}
                className="w-full bg-card border border-border text-text-primary px-2.5 py-1.5 rounded-sm text-xs transition-colors focus:outline-none focus:border-accent placeholder:text-text-muted"
                value={element.arrowStart || 'none'}
                onChange={(e) => onUpdate({ arrowStart: e.target.value })}
              >
                <option value="none">{t('properties.shape.markers.none')}</option>
                <option value="arrow">{t('properties.shape.markers.arrow')}</option>
                <option value="circle">{t('properties.shape.markers.circle')}</option>
                <option value="square">{t('properties.shape.markers.square')}</option>
                <option value="diamond">{t('properties.shape.markers.diamond')}</option>
              </Select>
            </div>
            <div className="flex flex-col gap-1">
              <div className="text-[11px] text-text-muted">{t('properties.shape.endMarker')}</div>
              <Select
                aria-label={t('properties.shape.endMarkerAria')}
                className="w-full bg-card border border-border text-text-primary px-2.5 py-1.5 rounded-sm text-xs transition-colors focus:outline-none focus:border-accent placeholder:text-text-muted"
                value={element.arrowEnd || 'none'}
                onChange={(e) => onUpdate({ arrowEnd: e.target.value })}
              >
                <option value="none">{t('properties.shape.markers.none')}</option>
                <option value="arrow">{t('properties.shape.markers.arrow')}</option>
                <option value="circle">{t('properties.shape.markers.circle')}</option>
                <option value="square">{t('properties.shape.markers.square')}</option>
                <option value="diamond">{t('properties.shape.markers.diamond')}</option>
              </Select>
            </div>
          </div>
          {(() => {
            const targets = (elements || []).filter(
              (candidate) => candidate.id !== element.id && candidate.type !== 'line'
            )
            const targetIds = new Set(targets.map((candidate) => candidate.id))
            const controls = [
              ['start', t('properties.shape.start')],
              ['end', t('properties.shape.end')],
            ]
            return (
              <fieldset
                className="mb-2.5 rounded border border-border p-2"
                disabled={element.locked}
              >
                <legend className="px-1 text-[11px] text-text-muted">
                  {t('properties.shape.connectorAttachments')}
                </legend>
                {controls.map(([endpointName, label]) => {
                  const connection = element.connections?.[endpointName]
                  const unavailable = connection && !targetIds.has(connection.targetId)
                  return (
                    <div key={endpointName} className="grid grid-cols-2 gap-2 mb-2 last:mb-0">
                      <label className="flex flex-col gap-1 text-[11px] text-text-muted">
                        {t('properties.shape.targetLabel', { side: label })}
                        <Select
                          aria-label={t('properties.shape.targetAria', { side: label })}
                          value={connection?.targetId || ''}
                          onChange={(event) => {
                            const targetId = event.target.value
                            onUpdate({
                              connections: connectionPatch(
                                element.connections,
                                endpointName,
                                targetId
                                  ? { targetId, anchor: connection?.anchor || 'center' }
                                  : null
                              ),
                            })
                          }}
                        >
                          <option value="">{t('properties.shape.freeEndpoint')}</option>
                          {unavailable && (
                            <option value={connection.targetId}>
                              {t('properties.shape.targetUnavailable')}
                            </option>
                          )}
                          {targets.map((target) => (
                            <option key={target.id} value={target.id}>
                              {target.name || target.title || `${target.type} ${target.id}`}
                            </option>
                          ))}
                        </Select>
                      </label>
                      <label className="flex flex-col gap-1 text-[11px] text-text-muted">
                        {t('properties.shape.anchorLabel', { side: label })}
                        <Select
                          aria-label={t('properties.shape.anchorAria', { side: label })}
                          disabled={!connection}
                          value={connection?.anchor || 'center'}
                          onChange={(event) =>
                            onUpdate({
                              connections: connectionPatch(element.connections, endpointName, {
                                targetId: connection.targetId,
                                anchor: event.target.value,
                              }),
                            })
                          }
                        >
                          {CONNECTION_ANCHORS.map(([value, anchorLabel]) => (
                            <option key={value} value={value}>
                              {getLocalizedConnectionAnchorLabel(value, anchorLabel, t)}
                            </option>
                          ))}
                        </Select>
                      </label>
                    </div>
                  )
                })}
              </fieldset>
            )
          })()}
        </>
      )}

      <div className="mb-2.5">
        <div className="text-[11px] text-text-muted mb-1">
          {t('common.opacityValue', {
            value: mixed.opacity?.isMixed ? '—' : `${Math.round((element.opacity ?? 1) * 100)}%`,
          })}
        </div>
        <input
          data-testid="prop-shape-opacity"
          data-mixed={mixed.opacity?.isMixed ? 'true' : undefined}
          aria-label={
            isLine ? t('properties.shape.lineOpacityAria') : t('properties.shape.shapeOpacityAria')
          }
          type="range"
          className="w-full accent-accent"
          min="0"
          max="100"
          value={Math.round((element.opacity ?? 1) * 100)}
          onChange={(e) => {
            const value = clampNumber(e.target.value, 0, 100, null)
            if (value === null) return
            onUpdate({ opacity: value / 100 })
          }}
        />
      </div>

      {!canonicalGeometrySelected &&
        !isLine &&
        (element.shape === 'rect' || element.shape === 'rounded-rect') && (
          <div className="mb-2.5">
            <div className="text-[11px] text-text-muted mb-1">
              {t('properties.shape.cornerRadius', { radius: element.borderRadius || 0 })}
            </div>
            <input
              data-testid="prop-shape-border-radius"
              aria-label={t('properties.shape.cornerRadiusAria')}
              type="range"
              className="w-full accent-accent"
              min="0"
              max="100"
              value={element.borderRadius || 0}
              onChange={(e) => {
                const value = clampNumber(e.target.value, 0, 100, null)
                if (value === null) return
                onUpdate({ borderRadius: value })
              }}
            />
          </div>
        )}

      {!isLine && (element.textHtml || canonicalLabel) && (
        <ShapeRichLabelEditor
          element={element}
          selectedElementIds={selectedElementIds}
          disabled={slideLocked}
          pptxSemantic={pptxSemantic}
          onUpdate={onUpdate}
        />
      )}
      {!isLine && !element.textHtml && !canonicalLabel && (
        <div className="flex flex-col gap-1 mb-2.5">
          <div className="text-[11px] text-text-muted">{t('properties.shape.labelText')}</div>
          <Input
            data-testid="prop-shape-label"
            aria-label={t('properties.shape.shapeLabelAria')}
            className="w-full bg-card border border-border text-text-primary px-2.5 py-1.5 rounded-sm text-xs transition-colors focus:outline-none focus:border-accent placeholder:text-text-muted"
            type="text"
            value={element.text || ''}
            disabled={slideLocked || Boolean(element.locked) || richLabelSelected}
            title={richLabelSelected ? t('properties.shape.richLabelDisabledTitle') : undefined}
            onChange={(e) => onUpdate({ text: e.target.value })}
            placeholder={t('properties.shape.textInsidePlaceholder')}
          />
        </div>
      )}

      {!isLine && element.text && !canonicalLabel && (
        <div className="grid grid-cols-2 gap-2 mb-2.5">
          <div className="flex flex-col gap-1">
            <div className="text-[11px] text-text-muted">{t('properties.shape.textSize')}</div>
            <FocusedAuthoringTextInput
              key={`${element.id}-shape-font`}
              data-testid="prop-shape-text-size"
              aria-label={t('properties.shape.shapeTextSizeAria')}
              className="w-full bg-card border border-border text-text-primary px-2.5 py-1.5 rounded-sm text-xs transition-colors focus:outline-none focus:border-accent placeholder:text-text-muted"
              type="number"
              min="8"
              max="144"
              value={element.fontSize || 16}
              onChange={(e) => {
                const value = clampNumber(e.target.value, 8, 144, null)
                if (value === null) return
                onUpdate({ fontSize: value })
              }}
            />
          </div>
          <div className="flex flex-col gap-1">
            <div className="text-[11px] text-text-muted">{t('properties.shape.textColor')}</div>
            <ColorPicker
              data-testid="prop-shape-text-color"
              aria-label={t('properties.shape.shapeTextColorAria')}
              aria-describedby={mixedDescription('textColor')}
              data-mixed={mixed.textColor?.isMixed ? 'true' : undefined}
              className="w-full h-8 border border-border rounded cursor-pointer shrink-0"
              value={element.textColor || '#ffffff'}
              onChange={(e) => onUpdate({ textColor: e.target.value })}
            />
            {mixedNotice(
              'textColor',
              t('properties.shape.shapeTextColorNotice'),
              element.textColor || '#ffffff'
            )}
          </div>
        </div>
      )}
    </>
  )
}
