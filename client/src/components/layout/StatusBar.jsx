import React, { useLayoutEffect, useRef, useState } from 'react'
import { LayoutGrid, Maximize, Play } from 'lucide-react'
import { useUIStore } from '../../stores/ui-store'
import { useEditorStore } from '../../stores/editor-store'
import { useUiTranslation } from '../../i18n/ui-locale'

const ZOOM_BTN =
  'ui-coarse-target ui-coarse-target-square h-7 w-7 sm:h-5 sm:w-5 flex items-center justify-center rounded hover:bg-black/10 transition-colors cursor-pointer leading-none'
const VIEW_BTN =
  'ui-coarse-target ui-coarse-target-square h-7 w-7 sm:w-6 sm:h-5 flex items-center justify-center rounded transition-colors cursor-pointer'
const DESIGN_CREDIT =
  'Designed by Xuan Bui Thanh - Department of Fundamental Engineering - Vietnam Naval Academy'
const tip = (t, key) => ({ title: t(key), 'aria-label': t(key) })

function ZoomControls({ t }) {
  const zoom = useUIStore((s) => s.zoom)
  const zoomIn = useUIStore((s) => s.zoomIn)
  const zoomOut = useUIStore((s) => s.zoomOut)
  const fitZoom = useUIStore((s) => s.fitZoom)
  const setZoom = useUIStore((s) => s.setZoom)
  const pct = Math.round(zoom * 100)

  return (
    <div className="flex items-center gap-1 text-[11px]">
      <button
        type="button"
        data-testid="statusbar-zoom-out"
        {...tip(t, 'statusBar.zoomOut')}
        onClick={zoomOut}
        className={ZOOM_BTN}
      >
        −
      </button>
      <input
        type="range"
        data-testid="statusbar-zoom-slider"
        aria-label={t('statusBar.zoomLevel')}
        min={10}
        max={400}
        step={5}
        value={pct}
        onChange={(e) => setZoom(parseInt(e.target.value, 10) / 100)}
        className="ui-coarse-target h-6 w-28 sm:h-1 sm:w-24 cursor-pointer accent-white/80"
      />
      <button
        type="button"
        data-testid="statusbar-zoom-in"
        {...tip(t, 'statusBar.zoomIn')}
        onClick={zoomIn}
        className={ZOOM_BTN}
      >
        +
      </button>
      <button
        type="button"
        data-testid="statusbar-zoom-fit"
        {...tip(t, 'statusBar.fitToWindow')}
        onClick={fitZoom}
        className="ui-coarse-target h-7 sm:h-5 px-2 sm:px-1.5 rounded hover:bg-black/10 transition-colors cursor-pointer whitespace-nowrap"
      >
        {t('statusBar.fit')}
      </button>
      <span
        data-testid="statusbar-zoom-display"
        className="ml-1 tabular-nums min-w-[36px] text-right"
      >
        {pct}%
      </span>
    </div>
  )
}

function SlidePosition({ current, total, vertical, masterName, t }) {
  const currentLabel = `${current + 1}${vertical != null ? `.${vertical + 1}` : ''}`
  const label = masterName
    ? t('statusBar.editingMaster', { name: masterName })
    : t('statusBar.slideOf', { current: currentLabel, total })
  return (
    <span
      data-testid="statusbar-slide-position"
      title={label}
      className="min-w-0 truncate tabular-nums"
    >
      {label}
    </span>
  )
}

function ViewSwitcher({ t }) {
  const viewMode = useEditorStore((s) => s.viewMode)
  const setViewMode = useEditorStore((s) => s.setViewMode)
  const presentHandler = useUIStore((s) => s.presentHandler)
  const modeClass = (mode) =>
    `${VIEW_BTN} ${viewMode === mode ? 'bg-black/20' : 'hover:bg-black/10'}`

  return (
    <div className="flex items-center gap-0.5">
      <button
        type="button"
        data-testid="statusbar-view-normal"
        {...tip(t, 'statusBar.normalView')}
        aria-pressed={viewMode === 'normal'}
        onClick={() => setViewMode('normal')}
        className={modeClass('normal')}
      >
        <Maximize size={12} />
      </button>
      <button
        type="button"
        data-testid="statusbar-view-sorter"
        {...tip(t, 'statusBar.slideSorter')}
        aria-pressed={viewMode === 'sorter'}
        onClick={() => setViewMode('sorter')}
        className={modeClass('sorter')}
      >
        <LayoutGrid size={12} />
      </button>
      <button
        type="button"
        data-testid="statusbar-view-present"
        {...tip(t, 'statusBar.present')}
        onClick={() => presentHandler?.()}
        className={`${VIEW_BTN} hover:bg-black/10`}
      >
        <Play size={12} />
      </button>
    </div>
  )
}

export function getStatusBarDensity(width) {
  if (width < 640) return 'compact'
  if (width < 1024) return 'standard'
  return 'wide'
}

export default function StatusBar() {
  const slidePosition = useUIStore((s) => s.slidePosition)
  const { locale, toggleLocale, t } = useUiTranslation()
  const editorActive = slidePosition.total > 0
  const footerRef = useRef(null)
  const [density, setDensity] = useState('standard')
  const versionText = `v${typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : 'dev'}`

  useLayoutEffect(() => {
    const node = footerRef.current
    if (!node || typeof ResizeObserver === 'undefined') return undefined
    const observer = new ResizeObserver(([entry]) => {
      setDensity(getStatusBarDensity(entry.contentRect.width))
    })
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  return (
    <footer
      ref={footerRef}
      data-density={density}
      className="min-h-8 sm:min-h-6 bg-brand-hover text-white flex flex-wrap items-center justify-between gap-x-2 gap-y-1 px-2 text-[11px] select-none z-[100] shrink-0 font-medium sm:px-6"
    >
      {editorActive && <SlidePosition {...slidePosition} t={t} />}
      {density === 'wide' && (
        <div
          data-testid="statusbar-attribution"
          className="flex min-w-0 flex-1 items-center gap-4 overflow-hidden"
        >
          <span className="truncate" title="NavSlides Editor">
            NavSlides Editor
          </span>
          <span className="min-w-0 truncate" title={DESIGN_CREDIT}>
            {DESIGN_CREDIT}
          </span>
        </div>
      )}
      <div
        data-testid="statusbar-critical-controls"
        className="ml-auto flex max-w-full shrink-0 flex-wrap items-center justify-end gap-2 sm:gap-4"
      >
        {editorActive && <ViewSwitcher t={t} />}
        {editorActive && <ZoomControls t={t} />}
        <button
          type="button"
          data-testid="statusbar-ui-locale-toggle"
          {...tip(t, 'statusBar.switchLanguage')}
          onClick={toggleLocale}
          className="ui-coarse-target h-7 sm:h-5 px-2 sm:px-1.5 rounded hover:bg-black/10 transition-colors cursor-pointer font-semibold uppercase"
        >
          {locale.toUpperCase()}
        </button>
        {density !== 'compact' && <span title={t('statusBar.version')}>{versionText}</span>}
      </div>
    </footer>
  )
}
