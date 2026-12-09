import {
  Code2,
  Film,
  LayoutGrid,
  Lightbulb,
  PanelLeft,
  PanelRight,
  Search,
  StickyNote,
} from 'lucide-react'
import RibbonSection from './ribbon-section'
import RibbonTabContentRow from './ribbon-tab-content-row'
import { Button } from '../ui'
import CanvasControls from './controls/canvas-controls'
import { useUIStore } from '../../stores/ui-store'
import { useEditorStore } from '../../stores/editor-store'
import { useUiTranslation } from '../../i18n/ui-locale'

function keyboardActivate(handler) {
  return (event) => {
    if (event.repeat) return
    if (event.key !== 'Enter' && event.key !== ' ') return
    event.preventDefault()
    handler?.()
  }
}

export default function ViewTabContent({
  viewMode,
  onTimeline,
  onCssEditor,
  onFindReplace,
  onSpeakerNotes,
  onToggleSlideSorter,
  onUpdatePresentation,
  onOpenSelectionPane,
  onToggleInspector,
  onToggleNavigator,
  onOpenDesignIdeas,
  isMaster,
}) {
  const { t } = useUiTranslation()
  const leftPanelOpen = useUIStore((s) => s.leftPanelOpen)
  const rightPanelOpen = useUIStore((s) => s.rightPanelOpen)
  const showDesignIdeas = useUIStore((s) => s.showDesignIdeas)
  const toggleLeftPanel = useUIStore((s) => s.toggleLeftPanel)
  const toggleRightPanel = useUIStore((s) => s.toggleRightPanel)
  const toggleDesignIdeas = useUIStore((s) => s.toggleDesignIdeas)
  const setShowTimeline = useEditorStore((s) => s.setShowTimeline)

  return (
    <RibbonTabContentRow>
      <RibbonSection
        label={t('ribbon.view.sections.show')}
        popupId="show"
        className="border-r border-border"
      >
        <CanvasControls onGridSizeChange={(gridSize) => onUpdatePresentation?.({ gridSize })} />
      </RibbonSection>

      <RibbonSection
        label={t('ribbon.view.sections.tools')}
        popupId="tools"
        className="border-r border-border"
      >
        <div className="flex items-center gap-0.5">
          <Button
            variant="ribbon"
            className="h-7"
            title={t('ribbon.view.tools.findReplace')}
            aria-label={t('ribbon.view.tools.findReplace')}
            onClick={onFindReplace}
          >
            <Search size={14} />
            <span className="text-[11px] hidden lg:inline">{t('ribbon.view.tools.find')}</span>
          </Button>
          <Button
            variant="ribbon"
            className="h-7"
            title={t('ribbon.view.tools.animationTimeline')}
            aria-label={t('ribbon.view.tools.animationTimeline')}
            onClick={() => {
              setShowTimeline(true)
              onTimeline?.()
            }}
          >
            <Film size={14} />
            <span className="text-[11px] hidden lg:inline">{t('ribbon.view.tools.timeline')}</span>
          </Button>
          <Button
            variant="ribbon"
            className="h-7"
            title={t('ribbon.view.tools.customCss')}
            aria-label={t('ribbon.view.tools.customCss')}
            onClick={onCssEditor}
          >
            <Code2 size={14} />
            <span className="text-[11px] hidden lg:inline">{t('ribbon.view.tools.css')}</span>
          </Button>
          <Button
            variant="ribbon"
            className="h-7"
            aria-label={t('ribbon.view.tools.speakerNotes')}
            onClick={onSpeakerNotes}
            disabled={isMaster}
            title={
              isMaster
                ? t('ribbon.view.tools.speakerNotesMaster')
                : t('ribbon.view.tools.speakerNotes')
            }
          >
            <StickyNote size={14} />
            <span className="text-[11px] hidden lg:inline">{t('ribbon.view.tools.notes')}</span>
          </Button>
          <Button
            variant="ribbon"
            className="h-7"
            aria-label={t('ribbon.view.tools.openSelectionPane')}
            title={t('ribbon.view.tools.selectionPane')}
            onClick={onOpenSelectionPane}
          >
            <PanelRight size={14} />
            <span className="text-[11px] hidden lg:inline">{t('ribbon.view.tools.layers')}</span>
          </Button>
        </div>
      </RibbonSection>

      <RibbonSection label={t('ribbon.view.sections.window')} popupId="window">
        <div className="flex items-center gap-0.5">
          <Button
            variant="ribbon"
            className={`h-7 ${leftPanelOpen ? 'bg-primary-light text-accent' : ''}`}
            title={t('ribbon.view.window.toggleSlidePanel')}
            aria-label={t('ribbon.view.window.toggleSlidePanel')}
            aria-pressed={leftPanelOpen}
            onClick={onToggleNavigator || toggleLeftPanel}
          >
            <PanelLeft size={14} />
            <span className="text-[11px] hidden lg:inline">{t('ribbon.view.window.slides')}</span>
          </Button>
          <Button
            variant="ribbon"
            data-testid="view-toggle-selection-pane"
            className={`h-7 ${rightPanelOpen ? 'bg-primary-light text-accent' : ''}`}
            title={t('ribbon.view.window.togglePropertiesPanel')}
            aria-label={t('ribbon.view.window.togglePropertiesPanel')}
            aria-pressed={rightPanelOpen}
            onClick={onToggleInspector || toggleRightPanel}
          >
            <PanelRight size={14} />
            <span className="text-[11px] hidden lg:inline">
              {t('ribbon.view.window.properties')}
            </span>
          </Button>
          <Button
            variant="ribbon"
            className={`h-7 ${viewMode === 'sorter' ? 'bg-primary-light text-accent' : ''}`}
            title={t('ribbon.view.window.slideSorter')}
            aria-label={t('ribbon.view.window.slideSorter')}
            aria-pressed={viewMode === 'sorter'}
            onMouseDown={(e) => {
              e.preventDefault()
              onToggleSlideSorter?.()
            }}
            onKeyDown={keyboardActivate(onToggleSlideSorter)}
          >
            <LayoutGrid size={14} />
            <span className="text-[11px] hidden lg:inline">{t('ribbon.view.window.sorter')}</span>
          </Button>
          <Button
            variant="ribbon"
            className={`h-7 ${showDesignIdeas ? 'bg-primary-light text-accent' : ''}`}
            title={t('ribbon.view.window.designIdeas')}
            aria-label={t('ribbon.view.window.toggleDesignIdeas')}
            aria-pressed={showDesignIdeas}
            onClick={onOpenDesignIdeas || toggleDesignIdeas}
          >
            <Lightbulb size={14} />
            <span className="text-[11px] hidden lg:inline">{t('ribbon.view.window.ideas')}</span>
          </Button>
        </div>
      </RibbonSection>
    </RibbonTabContentRow>
  )
}
