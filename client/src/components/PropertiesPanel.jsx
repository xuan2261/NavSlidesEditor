import { useEffect, useRef } from 'react'
import CollapsibleSection from './CollapsibleSection'
import SelectionPane from './SelectionPane'
import CommonElementControls from './properties/common-element-controls'
import ShapeProperties from './properties/shape-properties'
import ImageProperties from './properties/image-properties'
import ChartProperties from './properties/chart-properties'
import CodeProperties from './properties/code-properties'
import MediaProperties from './properties/media-properties'
import TableProperties from './properties/table-properties'
import MiscProperties from './properties/misc-properties'
import TimelineProperties from './properties/timeline-properties'
import ActionControls from './properties/action-controls'
import NativeRunHyperlinkControls from './properties/native-run-hyperlink-controls'
import { Button, Input, Select, ColorPicker } from '../components/ui'
import { MousePointer2 } from 'lucide-react'
import { clampNumber } from '../utils/number-input'
import GameTryLauncher from './education/game-try-launcher'
import InteractionVariableControls from './properties/interaction-variable-controls'
import NativeGroupFillProperties from './properties/native-group-fill-properties'
import projectionCapabilities from 'revealjs-shared/src/pptx-projection-capabilities.js'
import NativeOmmlEditor from './properties/native-omml-editor'
import { NativeSmartArtEditor } from './native-smartart/native-smartart-editor'
import NativeInheritanceTextProperties from './properties/native-inheritance-text-properties'
import InlineEquationEditor from './properties/inline-equation-editor'
import Task12VectorProperties from './properties/task12-vector-properties'
import {
  semanticInstance,
  semanticDefinition,
  semanticStyle,
} from 'revealjs-shared/src/pptx-semantic-records.js'
import { useUiTranslation } from '../i18n/ui-locale'

/**
 * Type-specific property panel router.
 * Renders the correct sub-panel based on element.type.
 */
function ElementTypeProperties({
  element,
  onUpdate,
  onDelete,
  onEditHtml,
  onEditCode,
  onEditLatex,
  elements,
  selectedElementIds,
  slideLocked,
  variables,
  pptxSemantic,
  onSemanticOperation,
}) {
  const { t } = useUiTranslation()
  if (element.svgDocument) {
    const available =
      onSemanticOperation &&
      pptxSemantic &&
      element.pptxInstanceId &&
      projectionCapabilities
        .getProjectionCapabilities(pptxSemantic, element.pptxInstanceId)
        .operations.includes('svg.edit')
    return (
      <Task12VectorProperties
        key={element.pptxInstanceId}
        document={element.svgDocument}
        instanceId={element.pptxInstanceId}
        disabled={!!(element.locked || slideLocked || !available)}
        onSemanticOperation={available ? onSemanticOperation : undefined}
      />
    )
  }
  if (element.ommlDocument || element.smartArtDocument) {
    const operation = element.ommlDocument ? 'omml.edit' : 'smartart.edit'
    const available =
      onSemanticOperation &&
      pptxSemantic &&
      element.pptxInstanceId &&
      projectionCapabilities
        .getProjectionCapabilities(pptxSemantic, element.pptxInstanceId)
        .operations.includes(operation)
    const blocked = !!(element.locked || slideLocked || !available)
    if (element.ommlDocument)
      return (
        <NativeOmmlEditor
          key={`${element.pptxInstanceId}:${element.ommlDocument.root.componentId}`}
          document={element.ommlDocument}
          instanceId={element.pptxInstanceId}
          mathFrame={element.mathFrame}
          theme={element.pptxTextContext?.theme}
          locked={blocked}
          onSemanticOperation={available ? onSemanticOperation : undefined}
        />
      )
    return (
      <NativeSmartArtEditor
        key={`${element.pptxInstanceId}:${element.smartArtDocument.componentId}`}
        document={element.smartArtDocument}
        instanceId={element.pptxInstanceId}
        bounds={element.pptxFamilyBounds}
        disabled={blocked}
        onSemanticOperation={available ? onSemanticOperation : undefined}
      />
    )
  }
  switch (element.type) {
    case 'shape':
    case 'line':
      return (
        <ShapeProperties
          element={element}
          onUpdate={onUpdate}
          elements={elements}
          selectedElementIds={selectedElementIds}
          slideLocked={slideLocked}
          pptxSemantic={pptxSemantic}
        />
      )
    case 'image':
      return (
        <ImageProperties
          element={element}
          onUpdate={onUpdate}
          elements={elements}
          selectedElementIds={selectedElementIds}
          pptxSemantic={pptxSemantic}
          slideLocked={slideLocked}
        />
      )
    case 'chart':
      return (
        <ChartProperties
          element={element}
          onUpdate={onUpdate}
          pptxSemantic={pptxSemantic}
          slideLocked={slideLocked}
          onSemanticOperation={
            onSemanticOperation &&
            element.pptxInstanceId &&
            pptxSemantic &&
            projectionCapabilities
              .getProjectionCapabilities(pptxSemantic, element.pptxInstanceId)
              .operations.includes('chart.edit')
              ? onSemanticOperation
              : undefined
          }
        />
      )
    case 'code':
      return <CodeProperties element={element} onUpdate={onUpdate} onEditCode={onEditCode} />
    case 'video':
    case 'audio':
      return (
        <MediaProperties
          element={element}
          onUpdate={onUpdate}
          elements={elements}
          selectedElementIds={selectedElementIds}
        />
      )
    case 'table':
      return (
        <TableProperties
          element={element}
          onUpdate={onUpdate}
          slideLocked={slideLocked}
          onSemanticOperation={
            onSemanticOperation &&
            element.pptxInstanceId &&
            pptxSemantic &&
            projectionCapabilities
              .getProjectionCapabilities(pptxSemantic, element.pptxInstanceId)
              .operations.includes('table.edit')
              ? onSemanticOperation
              : undefined
          }
          elements={elements}
          selectedElementIds={selectedElementIds}
        />
      )
    case 'timeline':
      return <TimelineProperties element={element} onUpdate={onUpdate} />
    case 'text':
      return (
        <CollapsibleSection title={t('properties.textFormatting.title')} defaultOpen={true}>
          <label className="mb-2 block text-xs text-text-secondary">
            {t('properties.textFormatting.fontSize')}
            <Input
              type="number"
              aria-label={t('properties.textFormatting.fontSize')}
              min={1}
              max={512}
              value={element.fontSize ?? 16}
              onChange={(event) =>
                onUpdate({
                  fontSize: clampNumber(event.target.value, 1, 512, element.fontSize ?? 16),
                })
              }
            />
          </label>
          <div className="mb-2 text-xs text-text-secondary">
            <div className="mb-1">{t('properties.textFormatting.color')}</div>
            <ColorPicker
              aria-label={t('properties.textFormatting.color')}
              value={element.textColor || 'auto'}
              onChange={(event) => onUpdate({ textColor: event.target.value })}
            />
          </div>
          <div className="rounded-md border border-border bg-card p-3 text-[11px] leading-5 text-text-secondary">
            <p className="m-0">{t('properties.textFormatting.hint')}</p>
          </div>
        </CollapsibleSection>
      )
    default:
      return (
        <MiscProperties
          element={element}
          onUpdate={onUpdate}
          onDelete={onDelete}
          onEditHtml={onEditHtml}
          onEditLatex={onEditLatex}
          variables={variables}
        />
      )
  }
}

export default function PropertiesPanel({
  slide,
  selectedElement,
  onUpdateSlide,
  onUpdateElement,
  onUpdateElements,
  onReorderElements,
  onDeleteElement,
  onBringForward,
  onSendBackward,
  onEditHtml,
  onEditCode,
  onEditLatex,
  presentation,
  onUpdatePresentation,
  selectedElementIds,
  onDeleteSelectedElements,
  onSelectElement,
  isTemplate = false,
  focusRequest,
  isMaster = false,
  editor,
  editingElementId,
}) {
  const { t } = useUiTranslation()
  const panelRef = useRef(null)
  const notesRef = useRef(null)
  const layersRef = useRef(null)
  useEffect(() => {
    const target =
      focusRequest?.section === 'notes'
        ? notesRef.current
        : focusRequest?.section === 'layers'
          ? layersRef.current?.querySelector('[role="list"]')
          : null
    const panel = panelRef.current
    if (!target || !panel) return
    target.focus({ preventScroll: true })
    const bounds = target.getBoundingClientRect()
    const viewport = panel.getBoundingClientRect()
    if (bounds.top < viewport.top || bounds.height > panel.clientHeight) {
      panel.scrollTop += bounds.top - viewport.top
    } else if (bounds.bottom > viewport.bottom) {
      panel.scrollTop += bounds.bottom - viewport.bottom
    }
  }, [focusRequest])
  if (!slide) {
    return (
      <div
        ref={panelRef}
        className="properties-panel w-60 min-h-0 flex-1 bg-panel text-text-primary border-l border-border overflow-y-auto flex flex-col tour-step-properties"
        role="complementary"
        aria-label={t('properties.panelLabel')}
      >
        <div className="prop-section">
          <p className="text-text-muted text-xs">{t('properties.noSlideSelected')}</p>
        </div>
      </div>
    )
  }

  const selectedGroup =
    selectedElementIds?.length === 1
      ? semanticInstance(presentation?.pptxSemantic, selectedElementIds[0])
      : undefined
  const groupDefinition = semanticDefinition(
    presentation?.pptxSemantic,
    selectedGroup?.definitionId
  )
  const groupDeclaration =
    groupDefinition?.kind === 'group' &&
    selectedGroup.slideId === slide.id &&
    !selectedGroup.lineage?.tombstone &&
    !selectedGroup.lineage?.paintOnly
      ? semanticStyle(presentation?.pptxSemantic, groupDefinition.content.geometrySource?.styleId)
          ?.payload
      : undefined
  return (
    <div
      ref={panelRef}
      className="properties-panel w-60 min-h-0 flex-1 bg-panel text-text-primary border-l border-border overflow-y-auto flex flex-col tour-step-properties"
      role="complementary"
      aria-label={t('properties.panelLabel')}
    >
      <div ref={layersRef}>
        <CollapsibleSection
          title={t('properties.selectionPane')}
          defaultOpen={focusRequest?.section === 'layers'}
          key={`layers-${focusRequest?.section === 'layers' ? focusRequest.request : 0}`}
        >
          <SelectionPane
            elements={slide?.elements || []}
            selectedIds={selectedElementIds || []}
            onSelect={(id, additive) => {
              if (typeof onSelectElement === 'function') onSelectElement(id, additive)
            }}
            onToggleVisibility={(id) => {
              const el = (slide?.elements || []).find((e) => e.id === id)
              if (el) onUpdateElement(id, { hidden: !el.hidden })
            }}
            onToggleLock={(id) => {
              const el = (slide?.elements || []).find((e) => e.id === id)
              if (el) onUpdateElement(id, { locked: !el.locked })
            }}
            onRename={(id, name) => onUpdateElement(id, { name })}
            onReorder={(fromIdx, toIdx) => {
              const els = [...(slide?.elements || [])].sort(
                (a, b) => (a.zIndex ?? 0) - (b.zIndex ?? 0)
              )
              const [moved] = els.splice(fromIdx, 1)
              els.splice(toIdx, 0, moved)
              const updates = els.map((el, i) => ({ id: el.id, zIndex: i }))
              if (typeof onReorderElements === 'function') {
                onReorderElements(updates)
              } else if (typeof onUpdateElements === 'function') {
                onUpdateElements(updates)
              } else {
                updates.forEach(({ id, zIndex }) => onUpdateElement(id, { zIndex }))
              }
            }}
          />
        </CollapsibleSection>
      </div>
      {/* Element Section */}
      {groupDeclaration?.paintComponentId && (
        <div className="min-w-0 p-4 border-b border-border">
          <NativeGroupFillProperties
            key={selectedGroup.id}
            document={presentation.pptxSemantic}
            frame={{
              ownerInstanceId: selectedGroup.id,
              componentId: groupDeclaration.paintComponentId,
            }}
            disabled={!!slide.locked}
            onUpdate={onUpdateElement}
          />
        </div>
      )}
      {selectedElement && (
        <div className="p-4 border-b border-border">
          <h3 className="text-[11px] font-semibold text-text-muted uppercase tracking-[0.06em] mb-3">
            {t('properties.element')}
          </h3>

          {/* Multi-select badge */}
          {selectedElementIds && selectedElementIds.length > 1 && (
            <div className="bg-hover border border-border rounded-md px-2.5 py-2 mb-2.5 flex items-center justify-between">
              <span className="flex items-center gap-1 text-xs text-text-secondary">
                <MousePointer2 size={13} />
                {t('properties.elementsSelected', { count: selectedElementIds.length })}
              </span>
              <Button
                variant="danger"
                className="text-[11px] px-2 py-0.5"
                onClick={onDeleteSelectedElements}
              >
                {t('properties.deleteAll')}
              </Button>
            </div>
          )}

          {/* Common controls: position, lock */}
          <CommonElementControls
            element={selectedElement}
            onUpdate={onUpdateElement}
            onBringForward={onBringForward}
            onSendBackward={onSendBackward}
            onDelete={onDeleteElement}
            elements={slide?.elements || []}
            selectedElementIds={selectedElementIds || []}
            pptxSemantic={presentation?.pptxSemantic}
          />

          {selectedElement.type === 'game' && (
            <GameTryLauncher
              key={`${slide.id}:${selectedElement.id}:try`}
              element={selectedElement}
              effectiveSlideId={slide.id}
              variables={presentation?.interactionVariables}
            />
          )}
          {/* Type-specific properties */}
          <ElementTypeProperties
            key={`${slide.id}:${selectedElement.id}`}
            slideLocked={slide.locked}
            element={selectedElement}
            onUpdate={onUpdateElement}
            onDelete={onDeleteElement}
            onEditHtml={onEditHtml}
            onEditCode={onEditCode}
            onEditLatex={onEditLatex}
            elements={slide?.elements || []}
            selectedElementIds={selectedElementIds || []}
            variables={presentation?.interactionVariables}
            pptxSemantic={presentation?.pptxSemantic}
            onSemanticOperation={
              onUpdateElement && !slide.locked && (selectedElementIds?.length ?? 1) === 1
                ? (operation) =>
                    onUpdateElement(selectedElement.id, { pptxProjectionOperation: operation })
                : undefined
            }
          />
          {selectedElement.type === 'text' &&
            selectedElement.id === editingElementId &&
            (selectedElementIds?.length ?? 1) === 1 && (
              <InlineEquationEditor
                editor={editor}
                instanceId={selectedElement.pptxInstanceId}
                locked={!!(slide.locked || selectedElement.locked)}
              />
            )}
          <NativeInheritanceTextProperties
            key={`${slide.id}:${selectedElement.id}:inheritance-text`}
            presentation={presentation}
            element={selectedElement}
            slide={slide}
            onUpdate={
              onUpdateElement && !slide.locked && (selectedElementIds?.length ?? 1) === 1
                ? (patch) => onUpdateElement(selectedElement.id, patch)
                : undefined
            }
          />
          <NativeRunHyperlinkControls
            key={`${slide.id}:${selectedElement.id}:run-hyperlinks`}
            presentation={presentation}
            element={selectedElement}
            slide={slide}
            onUpdate={
              onUpdateElement && !slide.locked && (selectedElementIds?.length ?? 1) === 1
                ? (patch) => onUpdateElement(selectedElement.id, patch)
                : undefined
            }
          />
          <CollapsibleSection title={t('properties.action')} defaultOpen={true}>
            <ActionControls
              element={selectedElement}
              onUpdate={onUpdateElement}
              presentation={presentation}
              slide={slide}
            />
          </CollapsibleSection>
        </div>
      )}

      {/* Presentation Settings */}
      {!selectedElement && !groupDeclaration && presentation && onUpdatePresentation && (
        <CollapsibleSection title={t('properties.presentationSettings')} defaultOpen={true}>
          <div className="flex flex-col gap-2.5">
            <div>
              <label
                htmlFor="presentation-auto-slide"
                className="text-[10px] text-text-muted mb-0.5"
              >
                {t('properties.presentation.autoSlide')}
              </label>
              <Input
                id="presentation-auto-slide"
                className="w-full px-2.5 py-1.5 text-xs"
                type="number"
                min="0"
                step="1"
                value={presentation.autoSlide ? presentation.autoSlide / 1000 : 0}
                onChange={(e) => {
                  const seconds = clampNumber(e.target.value, 0, null, 0)
                  onUpdatePresentation({ autoSlide: seconds * 1000 })
                }}
              />
            </div>
            <div>
              <label className="flex items-center h-7 gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={presentation.autoSlideLoop || false}
                  onChange={(e) => onUpdatePresentation({ autoSlideLoop: e.target.checked })}
                  className="accent-accent shrink-0"
                />
                <span className="text-[11px] text-text-secondary">
                  {t('properties.presentation.enableLoop')}
                </span>
              </label>
            </div>
          </div>
          <div className="mt-2.5">
            <label
              htmlFor="presentation-navigation-mode"
              className="text-[10px] text-text-muted mb-0.5"
            >
              {t('properties.presentation.navigationMode')}
            </label>
            <Select
              id="presentation-navigation-mode"
              className="w-full px-2.5 py-1.5 text-xs"
              value={presentation.navigationMode || 'default'}
              onChange={(e) => onUpdatePresentation({ navigationMode: e.target.value })}
            >
              <option value="default">{t('properties.presentation.modeDefault')}</option>
              <option value="linear">{t('properties.presentation.modeLinear')}</option>
            </Select>
          </div>
        </CollapsibleSection>
      )}
      {presentation && onUpdatePresentation && (
        <CollapsibleSection title={t('properties.interactionVariables')}>
          <InteractionVariableControls
            variables={presentation.interactionVariables || []}
            onChange={(interactionVariables) => onUpdatePresentation({ interactionVariables })}
          />
        </CollapsibleSection>
      )}

      {/* Slide Footer */}
      {!isMaster && (
        <SlideFooterSection
          slide={slide}
          presentation={presentation}
          onUpdateSlide={onUpdateSlide}
          onUpdatePresentation={onUpdatePresentation}
        />
      )}

      {/* Speaker Notes */}
      {!isMaster && (
        <div className="mt-6 border-t border-border pt-2">
          <CollapsibleSection
            title={t('properties.speakerNotes')}
            key={`notes-${focusRequest?.section === 'notes' ? focusRequest.request : 0}`}
          >
            <textarea
              ref={notesRef}
              aria-label={t('properties.notes.ariaLabel')}
              className="w-full bg-card border border-border text-text-primary px-2.5 py-2 rounded-sm text-xs resize-y min-h-[80px] focus:outline-none focus:border-accent placeholder:text-text-muted"
              value={slide.notes || ''}
              onChange={(e) => onUpdateSlide({ notes: e.target.value })}
              placeholder={t('properties.notes.placeholder')}
            />
          </CollapsibleSection>
        </div>
      )}

      {/* Custom CSS — template editor only */}
      {isTemplate && presentation && onUpdatePresentation && (
        <CollapsibleSection title={t('properties.customCss')}>
          <p className="text-[11px] text-text-muted mb-1.5">{t('properties.css.hint')}</p>
          <textarea
            aria-label={t('properties.css.ariaLabel')}
            value={presentation.customCSS || ''}
            onChange={(e) => onUpdatePresentation({ customCSS: e.target.value })}
            placeholder={t('properties.css.placeholder')}
            spellCheck={false}
            className="css-editor-textarea w-full min-h-[140px] rounded border font-mono resize-y outline-none"
            onKeyDown={(e) => {
              if (e.key === 'Tab' && !e.shiftKey) {
                e.preventDefault()
                const { selectionStart: s, selectionEnd: end, value } = e.target
                const next = value.substring(0, s) + '  ' + value.substring(end)
                e.target.value = next
                onUpdatePresentation({ customCSS: next })
                requestAnimationFrame(() => {
                  e.target.selectionStart = e.target.selectionEnd = s + 2
                })
              }
            }}
          />
        </CollapsibleSection>
      )}
    </div>
  )
}

function reindexFooterSectionOnSlide(slide, removedIndex) {
  const activeSection = slide?.activeSection
  const nextActiveSection = Number.isInteger(activeSection)
    ? activeSection === removedIndex
      ? null
      : activeSection > removedIndex
        ? activeSection - 1
        : activeSection
    : activeSection
  const children = Array.isArray(slide?.children)
    ? slide.children.map((child) => reindexFooterSectionOnSlide(child, removedIndex))
    : slide?.children
  return { ...slide, activeSection: nextActiveSection, children }
}

function removeSequenceSection(presentation, removedIndex) {
  const sections = [...(presentation?.sequenceSections || [])]
  sections.splice(removedIndex, 1)
  return {
    ...presentation,
    sequenceSections: sections,
    slides: (presentation?.slides || []).map((slide) =>
      reindexFooterSectionOnSlide(slide, removedIndex)
    ),
  }
}

/**
 * Slide footer configuration section (basic/sequence mode).
 */
function SlideFooterSection({ slide, presentation, onUpdateSlide, onUpdatePresentation }) {
  const { t } = useUiTranslation()
  return (
    <CollapsibleSection title={t('properties.slideFooter')}>
      {/* Per-slide page number toggle */}
      {presentation?.showPageNumbers && (
        <label className="flex items-center gap-2 cursor-pointer mb-2 select-none">
          <input
            type="checkbox"
            checked={slide.showPageNumber !== false}
            onChange={(e) => onUpdateSlide({ showPageNumber: e.target.checked })}
            className="accent-accent"
          />
          <span className="text-xs text-text-secondary">
            {t('properties.footer.showPageNumber')}
          </span>
        </label>
      )}

      {/* Basic mode: section name */}
      {(presentation?.footerMode || 'basic') === 'basic' && (
        <div className="w-full mb-2.5 flex flex-col">
          <Input
            aria-label={t('properties.footer.sectionNameAria')}
            className="w-full flex-1 px-2.5 py-1.5 text-xs"
            type="text"
            value={slide.section || ''}
            onChange={(e) => onUpdateSlide({ section: e.target.value })}
            placeholder={t('properties.footer.sectionNamePlaceholder')}
          />
        </div>
      )}

      {/* Sequence mode: active section picker */}
      {presentation?.footerMode === 'sequence' && (
        <div className="mb-2.5">
          <div className="text-[11px] text-text-muted mb-1">
            {t('properties.footer.activeSection')}
          </div>
          {(presentation.sequenceSections || []).length === 0 ? (
            <p className="text-[11px] text-text-muted">
              {t('properties.footer.noSectionsDefined')}
            </p>
          ) : (
            <div className="flex flex-col gap-1">
              <Button
                aria-pressed={slide.activeSection == null}
                aria-label={t('properties.footer.useNoActiveSection')}
                variant="ghost"
                className={`py-1 px-2 text-[11px] text-left cursor-pointer border rounded text-text-secondary ${slide.activeSection == null ? 'bg-accent text-white border-accent' : 'bg-hover border-border'}`}
                onClick={() => onUpdateSlide({ activeSection: null })}
              >
                {t('properties.footer.none')}
              </Button>
              {(presentation.sequenceSections || []).map((sec, i) => {
                const sectionName = sec || t('properties.footer.sectionIndexed', { index: i + 1 })
                return (
                  <Button
                    variant="ghost"
                    key={i}
                    aria-pressed={slide.activeSection === i}
                    aria-label={t('properties.footer.useFooterSection', {
                      index: i + 1,
                      name: sectionName,
                    })}
                    className={`py-1 px-2 text-[11px] text-left cursor-pointer border rounded text-text-secondary ${slide.activeSection === i ? 'bg-accent text-white border-accent' : 'bg-hover border-border'}`}
                    onClick={() => onUpdateSlide({ activeSection: i })}
                  >
                    {sectionName}
                  </Button>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* Footer style controls */}
      {(presentation?.showFooter || presentation?.showPageNumbers) &&
        presentation &&
        onUpdatePresentation && (
          <FooterStyleControls
            presentation={presentation}
            onUpdatePresentation={onUpdatePresentation}
          />
        )}
    </CollapsibleSection>
  )
}

/**
 * Footer style controls: mode selector, font, size, colors, sequence sections.
 */
function FooterStyleControls({ presentation, onUpdatePresentation }) {
  const { t } = useUiTranslation()
  return (
    <>
      <div className="text-[11px] text-text-muted mb-1 mt-1.5">
        {t('properties.footer.footerStyle')}
      </div>

      {/* Footer mode selector */}
      <div className="flex gap-1 mb-2">
        {[
          ['basic', t('properties.footer.basic')],
          ['sequence', t('properties.footer.sequence')],
        ].map(([mode, label]) => (
          <Button
            variant="ghost"
            key={mode}
            aria-pressed={(presentation.footerMode || 'basic') === mode}
            aria-label={t('properties.footer.footerModeAria', { label })}
            className={`flex-1 py-1 px-1 rounded text-[11px] text-center cursor-pointer border-none transition-all ${(presentation.footerMode || 'basic') === mode ? 'bg-accent text-white' : 'text-text-muted bg-transparent'}`}
            onClick={() => onUpdatePresentation({ footerMode: mode })}
          >
            {label}
          </Button>
        ))}
      </div>

      {/* Sequence section titles */}
      {presentation.footerMode === 'sequence' && (
        <div className="mb-2">
          <div className="text-[10px] text-text-muted mb-1">
            {t('properties.footer.sectionTitles')}
          </div>
          {(presentation.sequenceSections || []).map((sec, i) => {
            const sectionName = sec || t('properties.footer.sectionIndexed', { index: i + 1 })
            return (
              <div key={i} className="flex gap-1 mb-0.5">
                <Input
                  aria-label={t('properties.footer.sectionTitleAria', { index: i + 1 })}
                  type="text"
                  value={sec}
                  onChange={(e) => {
                    const sections = [...(presentation.sequenceSections || [])]
                    sections[i] = e.target.value
                    onUpdatePresentation({ sequenceSections: sections })
                  }}
                  placeholder={t('properties.footer.sectionIndexed', { index: i + 1 })}
                  className="px-2.5 py-1.5 text-xs flex-1"
                />
                <Button
                  variant="icon"
                  className="w-[22px] h-[22px] text-xs shrink-0"
                  title={t('properties.footer.removeSection')}
                  aria-label={t('properties.footer.removeSectionAria', {
                    index: i + 1,
                    name: sectionName,
                  })}
                  onClick={() =>
                    onUpdatePresentation((current) => removeSequenceSection(current, i))
                  }
                >
                  ×
                </Button>
              </div>
            )
          })}
          <Button
            variant="secondary"
            className="w-full justify-center text-[11px] px-2 py-0.5 mt-0.5"
            onClick={() => {
              const sections = [...(presentation.sequenceSections || []), '']
              onUpdatePresentation({ sequenceSections: sections })
            }}
          >
            {t('properties.footer.addSection')}
          </Button>
        </div>
      )}

      {/* Font / Size / Active color */}
      <div className="grid grid-cols-[1fr_48px_28px] gap-1.5 items-end">
        <div className="flex flex-col gap-1">
          <div className="text-[10px] text-text-muted">{t('properties.footer.font')}</div>
          <Select
            aria-label={t('properties.footer.fontFamilyAria')}
            className="px-1 py-0.5 text-[11px]"
            value={presentation.footerFontFamily || '-apple-system,sans-serif'}
            onChange={(e) => onUpdatePresentation({ footerFontFamily: e.target.value })}
          >
            <optgroup label={t('properties.footer.sansSerif')}>
              <option value="-apple-system,sans-serif">{t('properties.footer.system')}</option>
              <option value="Inter,sans-serif">Inter</option>
              <option value="Roboto,sans-serif">Roboto</option>
              <option value="'Open Sans',sans-serif">Open Sans</option>
              <option value="'Source Sans Pro',sans-serif">Source Sans Pro</option>
            </optgroup>
            <optgroup label={t('properties.footer.serif')}>
              <option value="'Playfair Display',serif">Playfair Display</option>
              <option value="Merriweather,serif">Merriweather</option>
              <option value="'Computer Modern Serif',serif">Computer Modern</option>
              <option value="'Computer Modern Sans',sans-serif">Computer Modern Sans</option>
              <option value="'Latin Modern Roman',serif">Latin Modern Roman</option>
            </optgroup>
            <optgroup label={t('properties.footer.monospace')}>
              <option value="'Fira Code',monospace">Fira Code</option>
              <option value="'JetBrains Mono',monospace">JetBrains Mono</option>
            </optgroup>
          </Select>
        </div>
        <div className="flex flex-col gap-1">
          <div className="text-[10px] text-text-muted">{t('properties.footer.size')}</div>
          <Input
            aria-label={t('properties.footer.fontSizeAria')}
            type="number"
            min="8"
            max="32"
            step="1"
            className="px-2.5 py-1.5 text-xs w-full"
            value={presentation.footerFontSize || 14}
            onChange={(e) =>
              onUpdatePresentation({
                footerFontSize: Math.max(8, Math.min(32, Number(e.target.value) || 14)),
              })
            }
          />
        </div>
        <div className="flex flex-col gap-1">
          <div className="text-[10px] text-text-muted">{t('properties.footer.active')}</div>
          <ColorPicker
            aria-label={t('properties.footer.activeColorAria')}
            value={presentation.footerColor || '#a8b4c8'}
            onChange={(e) => onUpdatePresentation({ footerColor: e.target.value })}
            className="w-7 h-7 p-[2px] bg-card border border-border rounded cursor-pointer"
          />
        </div>
      </div>
      {presentation.footerMode === 'sequence' && (
        <div className="flex items-center gap-1.5 mt-1.5">
          <div className="text-[10px] text-text-muted">{t('properties.footer.inactiveColor')}</div>
          <ColorPicker
            aria-label={t('properties.footer.inactiveColorAria')}
            value={presentation.footerInactiveColor || '#404060'}
            onChange={(e) => onUpdatePresentation({ footerInactiveColor: e.target.value })}
            className="w-7 h-7 p-[2px] bg-card border border-border rounded cursor-pointer"
          />
        </div>
      )}
    </>
  )
}
