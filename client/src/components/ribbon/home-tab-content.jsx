import RibbonSection from './ribbon-section'
import RibbonTabContentRow from './ribbon-tab-content-row'
import ClipboardButtons from './controls/clipboard-buttons'
import FontControls from './controls/ribbon-text-formatting-controls'
import ParagraphCompactControls from './controls/paragraph-compact-dropdown-controls'
import CanvasControls from './controls/canvas-controls'
import ArrangeControls from './controls/arrange-controls'
import { useSelectionPreservation } from '../../hooks/use-selection-preservation'
import { useUiTranslation } from '../../i18n/ui-locale'

export default function HomeTabContent({
  editor,
  selectedElement,
  onPaste,
  onCut,
  onCopy,
  onDuplicate,
  selectedCount,
  onGroup,
  onUngroup,
  onAlignElements,
  onBringForward,
  onSendBackward,
  onBringToFront,
  onSendToBack,
  onUpdatePresentation,
  availability,
}) {
  const { t } = useUiTranslation()
  const { rememberSelection, runTextCommand, handleTextCommandMouseDown } =
    useSelectionPreservation(editor)

  return (
    <RibbonTabContentRow>
      <RibbonSection
        label={t('ribbon.home.sections.clipboard')}
        popupId="clipboard"
        className="border-r border-border"
      >
        <ClipboardButtons
          onPaste={onPaste}
          onCut={onCut}
          onCopy={onCopy}
          onDuplicate={onDuplicate}
          availability={availability}
        />
      </RibbonSection>

      {editor && (
        <RibbonSection
          label={t('ribbon.home.sections.font')}
          popupId="font"
          className="border-r border-border"
        >
          <FontControls
            editor={editor}
            element={selectedElement}
            rememberSelection={rememberSelection}
            runTextCommand={runTextCommand}
            handleTextCommandMouseDown={handleTextCommandMouseDown}
          />
        </RibbonSection>
      )}

      {!editor && (
        <RibbonSection
          label={t('ribbon.home.sections.text')}
          popupId="text"
          className="border-r border-border"
        >
          <span className="text-[11px] text-text-muted whitespace-nowrap">
            {t('ribbon.home.editHint')}
          </span>
        </RibbonSection>
      )}

      {editor && (
        <RibbonSection
          label={t('ribbon.home.sections.paragraph')}
          popupId="paragraph"
          className="border-r border-border"
        >
          <ParagraphCompactControls
            editor={editor}
            rememberSelection={rememberSelection}
            runTextCommand={runTextCommand}
            handleTextCommandMouseDown={handleTextCommandMouseDown}
          />
        </RibbonSection>
      )}

      <RibbonSection
        label={t('ribbon.home.sections.canvas')}
        popupId="canvas"
        className="border-r border-border"
      >
        <CanvasControls onGridSizeChange={(gridSize) => onUpdatePresentation?.({ gridSize })} />
      </RibbonSection>

      <RibbonSection
        label={t('ribbon.home.sections.arrange')}
        popupId="arrange"
        className="border-r border-border"
      >
        <ArrangeControls
          selectedCount={selectedCount}
          onGroup={onGroup}
          onUngroup={onUngroup}
          onAlignElements={onAlignElements}
          onBringForward={onBringForward}
          onSendBackward={onSendBackward}
          onBringToFront={onBringToFront}
          onSendToBack={onSendToBack}
          availability={availability}
        />
      </RibbonSection>
    </RibbonTabContentRow>
  )
}
