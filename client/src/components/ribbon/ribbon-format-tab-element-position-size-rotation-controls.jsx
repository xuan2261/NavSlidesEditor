import { Lock, Unlock, RotateCw } from 'lucide-react'
import RibbonSection from './ribbon-section'
import RibbonTabContentRow from './ribbon-tab-content-row'
import { Button } from '../ui'
import { normalizeTableShape } from '../properties/table-properties-utils'
import { normalizeRotation } from '../../utils/element-update-fanout'
import { computeMixedSource, computeMixedValues } from '../../utils/selection-mixed-values'
import { handleRibbonKeyboardActivation } from './ribbon-keyboard-activation'
import ActionControls from '../properties/action-controls'
import HorizontalAlignmentControls from './ribbon-horizontal-alignment-controls'
import { resolveVideoSrc } from '../../utils/migrate-video-src'
import { semanticInstance, semanticDefinition } from 'revealjs-shared/src/pptx-semantic-records.js'
import { useUiTranslation } from '../../i18n/ui-locale'
import {
  getLocalizedAvailabilityReason,
  getLocalizedChartTypeLabel,
  getLocalizedObjectFitLabel,
} from '../../i18n/catalog-labels'

const OBJECT_FIT_OPTIONS = ['cover', 'contain', 'fill', 'none']
const CHART_TYPES = ['bar', 'line', 'pie', 'doughnut', 'radar', 'polarArea']
const CODE_LANGUAGES = [
  'javascript',
  'typescript',
  'python',
  'java',
  'c',
  'cpp',
  'csharp',
  'go',
  'rust',
  'ruby',
  'php',
  'swift',
  'kotlin',
  'html',
  'css',
  'sql',
  'bash',
  'json',
  'yaml',
  'xml',
  'markdown',
]

function ShapeControls({ element, onUpdateElement }) {
  const { t } = useUiTranslation()
  return (
    <>
      {element.type !== 'line' && (
        <RibbonSection
          label={t('ribbon.format.sections.fill')}
          popupId="fill"
          className="border-r border-border"
        >
          <div className="flex items-center h-7">
            <input
              type="color"
              className="w-7 h-7 rounded cursor-pointer border border-border"
              value={element.fill || '#6366f1'}
              onChange={(e) => onUpdateElement?.({ fill: e.target.value })}
              aria-label={t('ribbon.format.controls.fillColor')}
            />
          </div>
        </RibbonSection>
      )}
      <RibbonSection
        label={t('ribbon.format.sections.stroke')}
        popupId="stroke"
        className="border-r border-border"
      >
        <div className="flex items-center gap-1 h-7">
          <input
            type="color"
            className="w-7 h-7 rounded cursor-pointer border border-border"
            value={element.stroke || '#000000'}
            onChange={(e) => onUpdateElement?.({ stroke: e.target.value })}
            aria-label={t('ribbon.format.controls.strokeColor')}
          />
          <input
            type="number"
            className="w-10 h-7 rounded border border-border bg-secondary px-1 text-[11px] text-text-primary text-center focus:border-accent focus:outline-none"
            value={element.strokeWidth ?? 0}
            onChange={(e) =>
              onUpdateElement?.({ strokeWidth: Math.max(0, parseInt(e.target.value) || 0) })
            }
            min={0}
            aria-label={t('ribbon.format.controls.strokeWidth')}
          />
        </div>
      </RibbonSection>
    </>
  )
}

function ImageControls({ element, onUpdateElement, canonicalPictureSelected }) {
  const { t } = useUiTranslation()
  return (
    <>
      {!canonicalPictureSelected && (
        <RibbonSection
          label={t('ribbon.format.sections.fit')}
          popupId="fit"
          className="border-r border-border"
        >
          <select
            className="h-7 bg-card border border-border text-text-primary px-1.5 rounded text-xs cursor-pointer"
            value={element.objectFit || 'cover'}
            onChange={(e) => onUpdateElement?.({ objectFit: e.target.value })}
            aria-label={t('ribbon.format.controls.objectFit')}
          >
            {OBJECT_FIT_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {getLocalizedObjectFitLabel(opt, opt, t)}
              </option>
            ))}
          </select>
        </RibbonSection>
      )}
      <RibbonSection
        label={t('ribbon.format.sections.altText')}
        popupId="alt-text"
        className="border-r border-border"
      >
        <input
          type="text"
          className="w-24 h-7 rounded border border-border bg-secondary px-1.5 text-[11px] text-text-primary focus:border-accent focus:outline-none"
          value={element.alt || ''}
          onChange={(e) => onUpdateElement?.({ alt: e.target.value })}
          placeholder={t('ribbon.format.controls.altText')}
          aria-label={t('ribbon.format.controls.altText')}
        />
      </RibbonSection>
    </>
  )
}

function ChartControls({ element, onUpdateElement }) {
  const { t } = useUiTranslation()
  return (
    <RibbonSection
      label={t('ribbon.format.sections.chartType')}
      popupId="chart-type"
      className="border-r border-border"
    >
      <select
        className="h-7 bg-card border border-border text-text-primary px-1.5 rounded text-xs cursor-pointer"
        value={element.chartType || 'bar'}
        disabled={Boolean(element.pptxInstanceId)}
        onChange={(e) => onUpdateElement?.({ chartType: e.target.value })}
        aria-label={t('ribbon.format.controls.chartType')}
      >
        {CHART_TYPES.map((chartType) => (
          <option key={chartType} value={chartType}>
            {getLocalizedChartTypeLabel(chartType, chartType, t)}
          </option>
        ))}
      </select>
    </RibbonSection>
  )
}

function TableControls({ element, onUpdateElement }) {
  const { t } = useUiTranslation()
  const data = element.data || [['']]
  const rowCount = data.length
  const colCount = Math.max(1, ...data.map((row) => (row || []).length))

  const resizeData = (rows, cols) => {
    const nextData = Array.from({ length: rows }, (_, rowIndex) => {
      const sourceRow = data[rowIndex] || []
      return Array.from({ length: cols }, (_, colIndex) => sourceRow[colIndex] ?? '')
    })
    onUpdateElement?.(normalizeTableShape({ data: nextData }, element))
  }

  const updateNum = (kind, value) => {
    const num = parseInt(value, 10)
    if (Number.isNaN(num) || num < 1) return
    if (kind === 'rows') resizeData(num, colCount)
    if (kind === 'cols') resizeData(rowCount, num)
  }

  return (
    <RibbonSection
      label={t('ribbon.format.sections.table')}
      popupId="table"
      className="border-r border-border"
    >
      <div className="flex items-center gap-1 h-7">
        <label className="flex items-center gap-0.5">
          <span className="text-[10px] text-text-muted">
            {t('ribbon.format.controls.rowShort')}
          </span>
          <input
            type="number"
            className="w-10 h-7 rounded border border-border bg-secondary px-1 text-[11px] text-text-primary text-center focus:border-accent focus:outline-none"
            value={rowCount}
            onChange={(e) => updateNum('rows', e.target.value)}
            min={1}
            aria-label={t('ribbon.format.controls.rows')}
          />
        </label>
        <label className="flex items-center gap-0.5">
          <span className="text-[10px] text-text-muted">
            {t('ribbon.format.controls.colShort')}
          </span>
          <input
            type="number"
            className="w-10 h-7 rounded border border-border bg-secondary px-1 text-[11px] text-text-primary text-center focus:border-accent focus:outline-none"
            value={colCount}
            onChange={(e) => updateNum('cols', e.target.value)}
            min={1}
            aria-label={t('ribbon.format.controls.columns')}
          />
        </label>
      </div>
    </RibbonSection>
  )
}

function VideoControls({ element, onUpdateElement, sourceMixed }) {
  const { t } = useUiTranslation()
  return (
    <RibbonSection
      label={t('ribbon.format.sections.source')}
      popupId="source"
      className="border-r border-border"
    >
      <input
        type="text"
        className="w-32 h-7 rounded border border-border bg-secondary px-1.5 text-[11px] text-text-primary focus:border-accent focus:outline-none"
        value={
          sourceMixed ? '' : element.type === 'video' ? resolveVideoSrc(element) : element.src || ''
        }
        data-mixed={sourceMixed ? 'true' : undefined}
        onChange={(e) => onUpdateElement?.({ src: e.target.value })}
        placeholder={sourceMixed ? '—' : t('ribbon.format.controls.mediaUrl')}
        aria-label={t('ribbon.format.controls.sourceUrl')}
      />
    </RibbonSection>
  )
}

function CodeControls({ element, onUpdateElement }) {
  const { t } = useUiTranslation()
  return (
    <RibbonSection
      label={t('ribbon.format.sections.language')}
      popupId="language"
      className="border-r border-border"
    >
      <select
        className="h-7 bg-card border border-border text-text-primary px-1.5 rounded text-xs cursor-pointer max-w-[100px]"
        value={element.language || 'javascript'}
        onChange={(e) => onUpdateElement?.({ language: e.target.value })}
        aria-label={t('ribbon.format.controls.language')}
      >
        {CODE_LANGUAGES.map((lang) => (
          <option key={lang} value={lang}>
            {lang}
          </option>
        ))}
      </select>
    </RibbonSection>
  )
}

function ContextualControls({
  selectedElement,
  onUpdateElement,
  sourceMixed,
  canonicalPictureSelected,
}) {
  if (!selectedElement) return null

  switch (selectedElement.type) {
    case 'shape':
    case 'line':
      return <ShapeControls element={selectedElement} onUpdateElement={onUpdateElement} />
    case 'image':
      return (
        <ImageControls
          element={selectedElement}
          onUpdateElement={onUpdateElement}
          canonicalPictureSelected={canonicalPictureSelected}
        />
      )
    case 'chart':
      return <ChartControls element={selectedElement} onUpdateElement={onUpdateElement} />
    case 'table':
      return <TableControls element={selectedElement} onUpdateElement={onUpdateElement} />
    case 'video':
    case 'audio':
      return (
        <VideoControls
          element={selectedElement}
          onUpdateElement={onUpdateElement}
          sourceMixed={sourceMixed}
        />
      )
    case 'code':
      return <CodeControls element={selectedElement} onUpdateElement={onUpdateElement} />
    default:
      return null
  }
}

export default function FormatTabContent({
  selectedElement,
  onUpdateElement,
  onUpdateElements,
  onAlignElements,
  elements,
  slide,
  selectedElementIds,
  slideWidth,
  presentation,
  availability = {},
}) {
  const { t } = useUiTranslation()
  if (!selectedElement) {
    return (
      <RibbonTabContentRow>
        <RibbonSection label={t('ribbon.format.sections.selection')} popupId="selection">
          <span className="text-[11px] text-text-muted whitespace-nowrap">
            {t('ribbon.format.selectPrompt')}
          </span>
        </RibbonSection>
      </RibbonTabContentRow>
    )
  }

  // X/Y accept negatives (off-canvas bleed is valid) — no lower bound. Rotation
  // wraps to 0–359 so the ribbon and the Properties panel agree. W/H keep a
  // floor of 1 here; the apply path enforces the real minimum size.
  const updateNum = (key, value, min = null) => {
    const num = parseInt(value, 10)
    if (Number.isNaN(num)) return
    if (key === 'rotation') {
      onUpdateElement?.({ rotation: normalizeRotation(num) })
      return
    }
    if (min !== null && num < min) return
    onUpdateElement?.({ [key]: num })
  }

  const mixed = computeMixedValues(elements || [], selectedElementIds || [], [
    'x',
    'y',
    'width',
    'height',
    'rotation',
    'opacity',
    'locked',
  ])
  const opacityMixed = mixed.opacity?.isMixed
  const canonicalPictureSelected = [
    selectedElement,
    ...(elements || []).filter((element) => selectedElementIds?.includes(element.id)),
  ].some((element) => {
    const semantic = presentation?.pptxSemantic
    const instance = semanticInstance(semantic, element.pptxInstanceId)
    return Boolean(semanticDefinition(semantic, instance?.definitionId)?.content?.pictureDocument)
  })
  const sourceMixed =
    (selectedElement.type === 'audio' || selectedElement.type === 'video') &&
    computeMixedSource(elements || [selectedElement], selectedElementIds || [selectedElement.id])
      .isMixed
  // Blank a geometry field + show its placeholder when the selection diverges on
  // that key (parity with the Properties panel). Editing still writes — the apply
  // path fans the value to every selected element.
  const numProps = (key, fallback) =>
    mixed[key]?.isMixed ? { value: '', placeholder: '—' } : { value: fallback }
  const rotateSelection = () => {
    const ids = selectedElementIds?.length ? selectedElementIds : [selectedElement.id]
    const selected = (elements || [selectedElement]).filter((element) => ids.includes(element.id))
    onUpdateElements?.(
      selected.map((element) => ({
        id: element.id,
        rotation: normalizeRotation((element.rotation || 0) + 90),
      }))
    )
  }
  const arrangeDisabledTitle = availability.arrange
    ? getLocalizedAvailabilityReason(availability.arrange, t)
    : undefined

  return (
    <RibbonTabContentRow>
      <fieldset
        className="contents"
        disabled={Boolean(availability.arrange)}
        title={arrangeDisabledTitle}
      >
        <ContextualControls
          selectedElement={selectedElement}
          onUpdateElement={onUpdateElement}
          sourceMixed={sourceMixed}
          canonicalPictureSelected={canonicalPictureSelected}
        />
        <RibbonSection
          label={t('ribbon.format.sections.action')}
          popupId="action"
          className="border-r border-border"
        >
          <ActionControls
            element={selectedElement}
            onUpdate={onUpdateElement}
            presentation={presentation}
            slide={slide || { elements: elements || [selectedElement] }}
            compact
          />
        </RibbonSection>

        <RibbonSection
          label={t('ribbon.format.sections.position')}
          popupId="position"
          className="border-r border-border"
        >
          <div className="flex items-center gap-1 h-7">
            <label className="flex items-center gap-0.5">
              <span className="text-[10px] text-text-muted w-3">
                {t('ribbon.format.controls.xShort')}
              </span>
              <input
                type="number"
                className="w-12 h-7 rounded border border-border bg-secondary px-1 text-[11px] text-text-primary text-center focus:border-accent focus:outline-none"
                {...numProps('x', Math.round(selectedElement.x || 0))}
                onChange={(e) => updateNum('x', e.target.value)}
                aria-label={t('ribbon.format.controls.xPosition')}
              />
            </label>
            <label className="flex items-center gap-0.5">
              <span className="text-[10px] text-text-muted w-3">
                {t('ribbon.format.controls.yShort')}
              </span>
              <input
                type="number"
                className="w-12 h-7 rounded border border-border bg-secondary px-1 text-[11px] text-text-primary text-center focus:border-accent focus:outline-none"
                {...numProps('y', Math.round(selectedElement.y || 0))}
                onChange={(e) => updateNum('y', e.target.value)}
                aria-label={t('ribbon.format.controls.yPosition')}
              />
            </label>
          </div>
        </RibbonSection>

        <RibbonSection
          label={t('ribbon.format.sections.size')}
          popupId="size"
          className="border-r border-border"
        >
          <div className="flex items-center gap-1 h-7">
            <label className="flex items-center gap-0.5">
              <span className="text-[10px] text-text-muted w-3">
                {t('ribbon.format.controls.wShort')}
              </span>
              <input
                type="number"
                className="w-12 h-7 rounded border border-border bg-secondary px-1 text-[11px] text-text-primary text-center focus:border-accent focus:outline-none"
                {...numProps('width', Math.round(selectedElement.width || 0))}
                onChange={(e) => updateNum('width', e.target.value, 1)}
                aria-label={t('ribbon.format.controls.width')}
              />
            </label>
            <label className="flex items-center gap-0.5">
              <span className="text-[10px] text-text-muted w-3">
                {t('ribbon.format.controls.hShort')}
              </span>
              <input
                type="number"
                className="w-12 h-7 rounded border border-border bg-secondary px-1 text-[11px] text-text-primary text-center focus:border-accent focus:outline-none"
                {...numProps('height', Math.round(selectedElement.height || 0))}
                onChange={(e) => updateNum('height', e.target.value, 1)}
                aria-label={t('ribbon.format.controls.height')}
              />
            </label>
          </div>
        </RibbonSection>

        <RibbonSection
          label={t('ribbon.format.sections.rotate')}
          popupId="rotate"
          className="border-r border-border"
        >
          <div className="flex items-center gap-0.5 h-7">
            <input
              type="number"
              className="w-12 h-7 rounded border border-border bg-secondary px-1 text-[11px] text-text-primary text-center focus:border-accent focus:outline-none"
              {...numProps('rotation', Math.round(selectedElement.rotation || 0))}
              onChange={(e) => updateNum('rotation', e.target.value)}
              aria-label={t('ribbon.format.controls.rotationDegrees')}
            />
            <Button
              variant="icon"
              className="h-7 w-7"
              title={t('ribbon.format.controls.rotate90Title')}
              aria-label={t('ribbon.format.controls.rotate90Aria')}
              onMouseDown={(e) => {
                e.preventDefault()
                rotateSelection()
              }}
              onKeyDown={(e) => handleRibbonKeyboardActivation(e, rotateSelection)}
            >
              <RotateCw size={14} />
            </Button>
          </div>
        </RibbonSection>

        {!canonicalPictureSelected && (
          <RibbonSection
            label={t('ribbon.format.sections.opacity')}
            popupId="opacity"
            className="border-r border-border"
          >
            <div className="flex items-center gap-1 h-7">
              <input
                type="range"
                data-mixed={opacityMixed ? 'true' : undefined}
                className="w-16 accent-accent cursor-pointer"
                min={0}
                max={1}
                step={0.05}
                value={selectedElement.opacity ?? 1}
                onChange={(e) => onUpdateElement?.({ opacity: parseFloat(e.target.value) })}
                aria-label={t('ribbon.format.controls.opacity')}
              />
              <span className="text-[10px] text-text-muted w-6 text-right">
                {opacityMixed ? '—' : `${Math.round((selectedElement.opacity ?? 1) * 100)}%`}
              </span>
            </div>
          </RibbonSection>
        )}

        <HorizontalAlignmentControls
          element={selectedElement}
          selectedElementIds={selectedElementIds}
          slideWidth={slideWidth ?? presentation?.resolution?.width}
          onUpdateElement={onUpdateElement}
          onAlignElements={onAlignElements}
        />
      </fieldset>

      <RibbonSection label={t('ribbon.format.sections.properties')} popupId="properties">
        <Button
          variant="ribbon"
          className={selectedElement.locked ? 'bg-primary-light text-accent' : ''}
          title={
            mixed.locked?.isMixed
              ? t('ribbon.format.controls.mixedLock')
              : selectedElement.locked
                ? t('ribbon.format.controls.unlockElement')
                : t('ribbon.format.controls.lockElement')
          }
          aria-label={t('ribbon.format.controls.toggleLock')}
          aria-pressed={mixed.locked?.isMixed ? 'mixed' : Boolean(selectedElement.locked)}
          onMouseDown={(e) => {
            e.preventDefault()
            onUpdateElement?.({ locked: !selectedElement.locked })
          }}
          onKeyDown={(e) =>
            handleRibbonKeyboardActivation(e, () =>
              onUpdateElement?.({ locked: !selectedElement.locked })
            )
          }
        >
          {mixed.locked?.isMixed ? (
            <span aria-hidden="true">—</span>
          ) : selectedElement.locked ? (
            <Lock size={14} />
          ) : (
            <Unlock size={14} />
          )}
          <span className="hidden lg:inline">
            {mixed.locked?.isMixed
              ? t('common.mixed')
              : selectedElement.locked
                ? t('common.locked')
                : t('common.lock')}
          </span>
        </Button>
      </RibbonSection>
    </RibbonTabContentRow>
  )
}
