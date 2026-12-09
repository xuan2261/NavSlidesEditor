import { useState } from 'react'
import * as Tabs from '@radix-ui/react-tabs'
import { resolveRibbonActiveTab, useUIStore } from '../../stores/ui-store'
import HomeTabContent from './home-tab-content'
import InsertTabContent from './ribbon-insert-tab-element-galleries-panel'
import DesignTabContent from './design-tab-content'
import FormatTabContent from './ribbon-format-tab-element-position-size-rotation-controls'
import TransitionsTabContent from './transitions-tab-content'
import AnimationsTabContent from './ribbon-element-animation-effect-controls-tab-content'
import ViewTabContent from './ribbon-view-mode-controls-content'
import { RibbonDensityProvider } from './ribbon-density-context'
import { useUiTranslation } from '../../i18n/ui-locale'

const TAB_PANELS = {
  home: HomeTabContent,
  insert: InsertTabContent,
  design: DesignTabContent,
  format: FormatTabContent,
  transitions: TransitionsTabContent,
  animations: AnimationsTabContent,
  view: ViewTabContent,
}

export default function RibbonPanel(props) {
  const { t } = useUiTranslation()
  const activeTab = useUIStore((s) => s.activeTab)
  const setActiveTab = useUIStore((s) => s.setActiveTab)
  const formatContext = useUIStore((s) => s.formatContext)
  const lastNonContextualTab = useUIStore((s) => s.lastNonContextualTab)
  const [libraryOpen, setLibraryOpen] = useState(false)
  const handleLibraryVisibilityChange = (open) => {
    if (!open) setActiveTab('insert')
    setLibraryOpen(open)
  }

  const effectiveTab = resolveRibbonActiveTab(activeTab, formatContext, lastNonContextualTab)

  return (
    <Tabs.Root value={effectiveTab} onValueChange={setActiveTab} className="min-w-0 max-w-full">
      <RibbonDensityProvider
        data-testid="ribbon-panel-container"
        className="tour-step-ribbon relative h-[80px] min-w-0 max-w-full overflow-hidden bg-panel border-b border-border"
      >
        {Object.entries(TAB_PANELS).map(([id, Content]) => (
          <Tabs.Content
            key={id}
            value={id}
            forceMount={id === 'insert' && libraryOpen ? true : undefined}
            id={`ribbon-panel-${id}`}
            data-testid={`ribbon-tab-${id}-content`}
            aria-labelledby={`ribbon-tab-${id}`}
            className="absolute inset-0 hidden h-full w-full min-w-0 items-center overflow-hidden outline-none data-[state=active]:flex"
          >
            {props.isMaster && id === 'transitions' ? (
              <p className="px-4 text-xs text-text-secondary">
                {t('ribbon.transitions.masterBlocked')}
              </p>
            ) : (
              <Content
                {...props}
                slideElements={props.slide?.elements || []}
                {...(id === 'insert'
                  ? { onLibraryVisibilityChange: handleLibraryVisibilityChange }
                  : {})}
              />
            )}
          </Tabs.Content>
        ))}
      </RibbonDensityProvider>
    </Tabs.Root>
  )
}
