import { useRef, useState, useMemo } from 'react'
import {
  Palette,
  MonitorSmartphone,
  PanelBottom,
  Hash,
  Timer,
  Upload,
  Grid3x3,
  Repeat,
  Menu,
  Monitor,
  Square,
  MonitorPlay,
  MonitorSpeaker,
  Layers,
} from 'lucide-react'
import * as shared from 'revealjs-shared'
import RibbonSection from './ribbon-section'
import RibbonTabContentRow from './ribbon-tab-content-row'
import { Button } from '../ui'
import RibbonFloatingOverlay from './ribbon-floating-overlay'
import { handleRibbonKeyboardActivation } from './ribbon-keyboard-activation'
import { useUiTranslation } from '../../i18n/ui-locale'
import { getLocalizedFxLabel, getLocalizedThemeCategoryLabel } from '../../i18n/catalog-labels'

const {
  BG_COLORS = [],
  GRADIENT_PRESETS = [],
  THEME_PRESETS = [],
  SUPPORTED_REVEAL_THEMES = [],
  getDesignTokensForRevealTheme,
  listFx,
} = shared
const FX_LIST = typeof listFx === 'function' ? listFx() : []

const SIZE_PRESETS = [
  { label: '16:9', w: 960, h: 540, icon: Monitor },
  { label: '4:3', w: 960, h: 720, icon: Square },
  { label: 'Wide', w: 1280, h: 720, icon: MonitorPlay },
  { label: 'Ultra', w: 1920, h: 1080, icon: MonitorSpeaker },
]
function clearSlideThemeOverrides(slide) {
  return {
    ...slide,
    designTokens: undefined,
    ...(slide.children ? { children: slide.children.map(clearSlideThemeOverrides) } : {}),
  }
}

function ThemeSwatch({ preset, active, onSelect }) {
  const { t } = useUiTranslation()
  const c = preset.tokens.colors
  return (
    <button
      title={preset.label}
      aria-label={t('ribbon.design.themeGallery.applyTheme', { label: preset.label })}
      className={`flex items-center gap-1.5 rounded px-1.5 py-1 text-left cursor-pointer transition-colors w-full
        ${active ? 'bg-primary text-primary-foreground' : 'hover:bg-secondary text-text-primary'}`}
      onMouseDown={(e) => {
        e.preventDefault()
        onSelect(preset)
      }}
      onKeyDown={(e) => handleRibbonKeyboardActivation(e, () => onSelect(preset))}
    >
      <span
        className="flex h-5 w-7 shrink-0 items-center justify-center rounded-sm border border-border/60 text-[9px] font-bold"
        style={{ background: c.bg, color: c.text }}
      >
        <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: c.accent }} />
      </span>
      <span className="truncate text-[10px] leading-tight">{preset.label}</span>
    </button>
  )
}

function ThemeGallery({
  open,
  anchorRef,
  current,
  currentTokens,
  onSelect,
  onSelectPreset,
  onApplyToAll,
  onClose,
}) {
  const { t } = useUiTranslation()
  const grouped = useMemo(() => {
    const byCat = {}
    for (const p of THEME_PRESETS) {
      ;(byCat[p.category] ||= []).push(p)
    }
    return byCat
  }, [])
  // A preset is "active" when its accent matches the deck's current accent token.
  const activeAccent = currentTokens?.colors?.accent

  return (
    <RibbonFloatingOverlay
      open={open}
      anchorRef={anchorRef}
      onClose={onClose}
      dataRibbonPopup="theme-gallery"
      className="bg-card border border-border rounded-lg p-2 shadow-xl w-[320px] max-h-[460px] overflow-y-auto"
    >
      <div className="flex items-center justify-between mb-1.5">
        <div className="text-[10px] font-semibold text-text-primary">
          {t('ribbon.design.themeGallery.title')}
        </div>
        <button
          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] text-text-secondary hover:bg-secondary hover:text-text-primary cursor-pointer"
          title={t('ribbon.design.themeGallery.applyToAllTitle')}
          aria-label={t('ribbon.design.themeGallery.applyToAllAria')}
          onMouseDown={(e) => {
            e.preventDefault()
            onApplyToAll()
          }}
          onKeyDown={(e) => handleRibbonKeyboardActivation(e, onApplyToAll)}
        >
          <Layers size={11} /> {t('ribbon.design.themeGallery.applyToAll')}
        </button>
      </div>
      {Object.keys(grouped)
        .sort()
        .map((cat) => (
          <div key={cat} className="mb-1.5">
            <div className="text-[9px] uppercase tracking-wide text-text-muted mb-0.5 px-0.5">
              {getLocalizedThemeCategoryLabel(cat, t)}
            </div>
            <div className="grid grid-cols-2 gap-0.5">
              {grouped[cat].map((p) => (
                <ThemeSwatch
                  key={p.id}
                  preset={p}
                  active={activeAccent != null && p.tokens.colors.accent === activeAccent}
                  onSelect={onSelectPreset}
                />
              ))}
            </div>
          </div>
        ))}
      <div className="mt-1 border-t border-border pt-1.5">
        <div className="text-[9px] uppercase tracking-wide text-text-muted mb-0.5 px-0.5">
          {t('ribbon.design.themeGallery.baseRevealTheme')}
        </div>
        <div className="grid grid-cols-3 gap-1">
          {SUPPORTED_REVEAL_THEMES.map((revealTheme) => (
            <button
              key={revealTheme}
              className={`px-1.5 py-1 rounded text-[10px] capitalize cursor-pointer transition-colors
                ${current === revealTheme ? 'bg-primary text-primary-foreground' : 'hover:bg-secondary text-text-primary'}`}
              onMouseDown={(e) => {
                e.preventDefault()
                onSelect(revealTheme)
              }}
              onKeyDown={(e) => handleRibbonKeyboardActivation(e, () => onSelect(revealTheme))}
            >
              {revealTheme}
            </button>
          ))}
        </div>
      </div>
    </RibbonFloatingOverlay>
  )
}

function BackgroundControls({ open, anchorRef, slide, onUpdateSlide, onClose }) {
  const { t } = useUiTranslation()
  const bg = slide?.background || { type: 'color', color: '#1e1e2e' }
  const bgType = bg.type || 'color'

  const setBgType = (type) => onUpdateSlide({ background: { ...bg, type } })
  const setBgColor = (color) => onUpdateSlide({ background: { ...bg, type: 'color', color } })
  const setBgGradient = (gradient) =>
    onUpdateSlide({ background: { ...bg, type: 'gradient', gradient } })
  const setBgImage = (image) => onUpdateSlide({ background: { ...bg, type: 'image', image } })
  const setBgFx = (fxUpdates) =>
    onUpdateSlide({
      background: {
        ...bg,
        type: 'fx',
        fx: { name: 'gradient-blob', ...(bg.fx || {}), ...fxUpdates },
      },
    })

  const uploadBgImage = (file) => {
    if (!file) return
    const reader = new FileReader()
    reader.onload = (event) => {
      const image = event.target?.result
      if (typeof image === 'string') setBgImage(image)
    }
    reader.readAsDataURL(file)
  }

  return (
    <RibbonFloatingOverlay
      open={open}
      anchorRef={anchorRef}
      onClose={onClose}
      dataRibbonPopup="background-controls"
      className="bg-card border border-border rounded-lg p-2 shadow-xl w-[200px]"
    >
      <div className="text-[10px] font-semibold text-text-primary mb-1.5">
        {t('ribbon.design.backgroundControls.heading')}
      </div>
      <div className="flex gap-1 mb-2 flex-wrap">
        {['color', 'gradient', 'image', 'fx', 'none'].map((type) => (
          <button
            key={type}
            className={`px-1.5 py-0.5 rounded text-[10px] capitalize cursor-pointer transition-colors
              ${bgType === type ? 'bg-primary text-primary-foreground' : 'bg-secondary text-text-primary hover:bg-border'}`}
            onMouseDown={(e) => {
              e.preventDefault()
              setBgType(type)
            }}
            onKeyDown={(e) => handleRibbonKeyboardActivation(e, () => setBgType(type))}
          >
            {t(`ribbon.design.backgroundControls.types.${type}`)}
          </button>
        ))}
      </div>
      {bgType === 'color' && (
        <div className="grid grid-cols-8 gap-1">
          {BG_COLORS.map((color) => (
            <div
              key={color}
              role="button"
              tabIndex={0}
              aria-label={t('ribbon.design.backgroundControls.bgColorAria', { color })}
              className={`w-full aspect-square rounded cursor-pointer focus:outline-none focus:ring-2 focus:ring-focus
                ${bg.color === color ? 'border-2 border-white' : 'border border-border'}`}
              style={{ backgroundColor: color }}
              onMouseDown={(e) => {
                e.preventDefault()
                setBgColor(color)
              }}
              onKeyDown={(e) => handleRibbonKeyboardActivation(e, () => setBgColor(color))}
            />
          ))}
        </div>
      )}
      {bgType === 'gradient' && (
        <div className="grid grid-cols-4 gap-1">
          {GRADIENT_PRESETS.slice(0, 12).map((preset, i) => (
            <div
              key={i}
              role="button"
              tabIndex={0}
              aria-label={t('ribbon.design.backgroundControls.gradientAria', { index: i + 1 })}
              className={`w-full aspect-square rounded cursor-pointer focus:outline-none focus:ring-2 focus:ring-focus
                ${bg.gradient === preset ? 'border-2 border-white' : 'border border-border'}`}
              style={{ background: preset }}
              onMouseDown={(e) => {
                e.preventDefault()
                setBgGradient(preset)
              }}
              onKeyDown={(e) => handleRibbonKeyboardActivation(e, () => setBgGradient(preset))}
            />
          ))}
        </div>
      )}
      {bgType === 'none' && (
        <p className="text-[10px] text-text-muted">
          {t('ribbon.design.backgroundControls.noBackground')}
        </p>
      )}
      {bgType === 'fx' && (
        <div className="space-y-2">
          <select
            className="w-full rounded border border-border bg-card px-2 py-1 text-[11px] text-text-primary outline-none focus:border-accent"
            value={bg.fx?.name || 'gradient-blob'}
            onMouseDown={(e) => e.stopPropagation()}
            onChange={(e) => setBgFx({ name: e.target.value })}
            aria-label={t('ribbon.design.backgroundControls.fxAria')}
          >
            {FX_LIST.map((m) => (
              <option key={m.name} value={m.name}>
                {getLocalizedFxLabel(m.name, m.label, t)}
              </option>
            ))}
          </select>
          <label className="flex items-center gap-2 text-[10px] text-text-secondary">
            {t('ribbon.design.backgroundControls.printFallback')}
            <input
              type="color"
              className="h-6 w-8 cursor-pointer rounded border border-border bg-transparent"
              value={bg.fx?.fallbackColor || '#0d0221'}
              onMouseDown={(e) => e.stopPropagation()}
              onChange={(e) => setBgFx({ fallbackColor: e.target.value })}
              aria-label={t('ribbon.design.backgroundControls.printFallbackAria')}
            />
          </label>
          <p className="text-[9px] text-text-muted leading-snug">
            {t('ribbon.design.backgroundControls.fxNote')}
          </p>
        </div>
      )}
      {bgType === 'image' && (
        <div className="space-y-2">
          {bg.image && (
            <div
              className="h-16 rounded border border-border bg-cover bg-center"
              style={{ backgroundImage: `url(${bg.image})` }}
              aria-label={t('ribbon.design.backgroundControls.imagePreviewAria')}
            />
          )}
          <input
            className="w-full rounded border border-border bg-card px-2 py-1 text-[11px] text-text-primary outline-none focus:border-accent"
            value={bg.image || ''}
            onMouseDown={(e) => e.stopPropagation()}
            onChange={(e) => setBgImage(e.target.value)}
            placeholder={t('ribbon.design.backgroundControls.imageUrlPlaceholder')}
            aria-label={t('ribbon.design.backgroundControls.imageUrlAria')}
          />
          <label className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-md px-2 text-[11px] text-text-secondary hover:bg-hover hover:text-text-primary">
            <Upload size={12} />
            {t('common.upload')}
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => uploadBgImage(e.target.files?.[0])}
            />
          </label>
        </div>
      )}
    </RibbonFloatingOverlay>
  )
}

export default function DesignTabContent({
  presentation,
  slide,
  onUpdateSlide,
  onUpdatePresentation,
  onOpenLayoutManager,
  isMaster,
}) {
  const { t } = useUiTranslation()
  const [showThemes, setShowThemes] = useState(false)
  const [showBg, setShowBg] = useState(false)
  const themeTriggerRef = useRef(null)
  const bgTriggerRef = useRef(null)

  const currentTheme = presentation?.theme || 'black'
  const presenterTools = presentation?.presenterTools || {}
  const updatePresenterTool = (key, value) => {
    onUpdatePresentation?.({ presenterTools: { ...presenterTools, [key]: value } })
  }

  return (
    <RibbonTabContentRow>
      <RibbonSection
        label={t('ribbon.design.sections.themes')}
        popupId="themes"
        className="border-r border-border"
      >
        <div className="relative">
          <Button
            variant="ribbon"
            className="h-7"
            ref={themeTriggerRef}
            title={t('ribbon.design.themeGallery.presentationTheme')}
            aria-label={t('ribbon.design.themeGallery.changeTheme')}
            onMouseDown={(e) => {
              e.preventDefault()
              setShowThemes((v) => !v)
            }}
            onKeyDown={(e) => handleRibbonKeyboardActivation(e, () => setShowThemes((v) => !v))}
          >
            <Palette size={14} />
            <span className="text-[11px] capitalize hidden lg:inline">{currentTheme}</span>
          </Button>
          {showThemes && (
            <ThemeGallery
              open={showThemes}
              anchorRef={themeTriggerRef}
              current={currentTheme}
              currentTokens={presentation?.designTokens}
              onSelect={(selectedTheme) => {
                onUpdatePresentation?.({
                  theme: selectedTheme,
                  designTokens: getDesignTokensForRevealTheme?.(selectedTheme),
                })
                setShowThemes(false)
              }}
              onSelectPreset={(preset) => {
                // Live-switch: set deck tokens + closest reveal theme. Recolors all
                // 'auto' content instantly (new decks + built-in templates).
                onUpdatePresentation?.({ designTokens: preset.tokens, theme: preset.revealTheme })
              }}
              onApplyToAll={() => {
                // One undoable step: set deck tokens (current or default) AND clear
                // every per-slide token override so the whole deck shares one theme.
                onUpdatePresentation?.((prev) => ({
                  ...prev,
                  designTokens: prev?.designTokens || undefined,
                  slides: (prev?.slides || []).map(clearSlideThemeOverrides),
                }))
                setShowThemes(false)
              }}
              onClose={() => setShowThemes(false)}
            />
          )}
        </div>
      </RibbonSection>

      <RibbonSection
        label={t('ribbon.design.sections.layouts')}
        popupId="layouts"
        className="border-r border-border"
      >
        <Button
          variant="ribbon"
          className="h-7"
          title={t('ribbon.design.layouts.openManager')}
          aria-label={t('ribbon.design.layouts.openManager')}
          onMouseDown={(event) => {
            event.preventDefault()
            onOpenLayoutManager?.()
          }}
          onKeyDown={(event) =>
            handleRibbonKeyboardActivation(event, () => onOpenLayoutManager?.())
          }
        >
          <Layers size={14} />
          <span className="text-[11px] hidden lg:inline">{t('ribbon.design.layouts.label')}</span>
        </Button>
      </RibbonSection>

      <RibbonSection
        label={t('ribbon.design.sections.background')}
        popupId="background"
        className="border-r border-border"
      >
        <div className="relative">
          <Button
            variant="ribbon"
            className="h-7"
            ref={bgTriggerRef}
            title={
              isMaster
                ? t('ribbon.design.backgroundControls.masterBlocked')
                : t('ribbon.design.backgroundControls.slideBackgroundTitle')
            }
            aria-label={t('ribbon.design.backgroundControls.changeBackground')}
            disabled={isMaster || Boolean(slide?.locked)}
            onMouseDown={(e) => {
              e.preventDefault()
              setShowBg((v) => !v)
            }}
            onKeyDown={(e) => handleRibbonKeyboardActivation(e, () => setShowBg((v) => !v))}
          >
            <div
              className="w-3.5 h-3.5 rounded-sm shrink-0 border border-border"
              style={
                slide?.background?.type === 'image' && slide.background.image
                  ? {
                      backgroundImage: `url(${slide.background.image})`,
                      backgroundSize: 'cover',
                      backgroundPosition: 'center',
                    }
                  : slide?.background?.type === 'gradient'
                    ? { background: slide.background.gradient }
                    : { backgroundColor: slide?.background?.color || '#1e1e2e' }
              }
            />
            <span className="text-[11px] hidden lg:inline">
              {t('ribbon.design.backgroundControls.buttonLabel')}
            </span>
          </Button>
          {showBg && slide && !slide.locked && onUpdateSlide && (
            <BackgroundControls
              open={showBg}
              anchorRef={bgTriggerRef}
              slide={slide}
              onUpdateSlide={onUpdateSlide}
              onClose={() => setShowBg(false)}
            />
          )}
        </div>
      </RibbonSection>

      <RibbonSection
        label={t('ribbon.design.sections.slideSize')}
        popupId="slide-size"
        className="border-r border-border"
      >
        <div className="flex items-center gap-0.5">
          {SIZE_PRESETS.map((preset) => {
            const displayLabel =
              preset.label === 'Wide'
                ? t('ribbon.design.sizePresets.wide')
                : preset.label === 'Ultra'
                  ? t('ribbon.design.sizePresets.ultra')
                  : preset.label
            return (
              <Button
                key={preset.label}
                variant="ribbon"
                className="h-7 px-1.5 text-[10px]"
                title={`${preset.w}×${preset.h}`}
                aria-label={t('ribbon.design.sizePresets.setSize', { label: displayLabel })}
                onMouseDown={(e) => {
                  e.preventDefault()
                  onUpdatePresentation?.({ resolution: { width: preset.w, height: preset.h } })
                }}
                onKeyDown={(e) =>
                  handleRibbonKeyboardActivation(e, () =>
                    onUpdatePresentation?.({ resolution: { width: preset.w, height: preset.h } })
                  )
                }
              >
                <preset.icon size={12} />
                <span className="hidden xl:inline">{displayLabel}</span>
              </Button>
            )
          })}
        </div>
      </RibbonSection>

      <RibbonSection
        label={t('ribbon.design.sections.footer')}
        popupId="footer"
        className="border-r border-border"
      >
        <div className="flex items-center gap-1">
          <Button
            variant="ribbon"
            className="h-7"
            title={t('ribbon.design.footer.showFooter')}
            aria-label={t('ribbon.design.footer.toggleFooter')}
            onMouseDown={(e) => {
              e.preventDefault()
              onUpdatePresentation?.({ showFooter: !presentation?.showFooter })
            }}
            onKeyDown={(e) =>
              handleRibbonKeyboardActivation(e, () =>
                onUpdatePresentation?.({ showFooter: !presentation?.showFooter })
              )
            }
          >
            <PanelBottom size={14} />
            <span className="text-[11px] hidden lg:inline">
              {presentation?.showFooter
                ? t('ribbon.design.footer.footerOn')
                : t('ribbon.design.footer.footerOff')}
            </span>
          </Button>
          <Button
            variant="ribbon"
            className="h-7"
            title={t('ribbon.design.footer.showPageNumbers')}
            aria-label={t('ribbon.design.footer.togglePageNumbers')}
            onMouseDown={(e) => {
              e.preventDefault()
              onUpdatePresentation?.({ showPageNumbers: !presentation?.showPageNumbers })
            }}
            onKeyDown={(e) =>
              handleRibbonKeyboardActivation(e, () =>
                onUpdatePresentation?.({ showPageNumbers: !presentation?.showPageNumbers })
              )
            }
          >
            <Hash size={14} />
            <span className="text-[11px] hidden lg:inline">
              {presentation?.showPageNumbers
                ? t('ribbon.design.footer.numbersOn')
                : t('ribbon.design.footer.numbersOff')}
            </span>
          </Button>
          <select
            className="h-7 rounded border border-border bg-secondary px-1 text-[11px] text-text-primary outline-none focus:border-accent"
            value={presentation?.pageNumberFormat || 'c/t'}
            onMouseDown={(e) => e.stopPropagation()}
            onChange={(e) => onUpdatePresentation?.({ pageNumberFormat: e.target.value })}
            aria-label={t('ribbon.design.footer.pageNumberFormat')}
          >
            <option value="c/t">1 / 10</option>
            <option value="n">1</option>
          </select>
        </div>
      </RibbonSection>

      <RibbonSection label={t('ribbon.design.sections.navigation')} popupId="navigation">
        <div className="flex items-center gap-0.5">
          <Button
            variant="icon"
            className={`h-7 w-7 ${presentation?.autoSlide ? 'bg-primary-light text-accent' : ''}`}
            title={t('ribbon.design.navigation.autoAdvance')}
            aria-label={t('ribbon.design.navigation.toggleAutoAdvance')}
            onMouseDown={(e) => {
              e.preventDefault()
              onUpdatePresentation?.({ autoSlide: presentation?.autoSlide ? 0 : 5000 })
            }}
            onKeyDown={(e) =>
              handleRibbonKeyboardActivation(e, () =>
                onUpdatePresentation?.({ autoSlide: presentation?.autoSlide ? 0 : 5000 })
              )
            }
          >
            <Timer size={14} />
          </Button>
          <Button
            variant="icon"
            className={`h-7 w-7 ${presentation?.autoSlideLoop ? 'bg-primary-light text-accent' : ''}`}
            title={t('ribbon.design.navigation.loopPresentation')}
            aria-label={t('ribbon.design.navigation.toggleLoop')}
            onMouseDown={(e) => {
              e.preventDefault()
              onUpdatePresentation?.({ autoSlideLoop: !presentation?.autoSlideLoop })
            }}
            onKeyDown={(e) =>
              handleRibbonKeyboardActivation(e, () =>
                onUpdatePresentation?.({ autoSlideLoop: !presentation?.autoSlideLoop })
              )
            }
          >
            <Repeat size={14} />
          </Button>
          <Button
            variant="icon"
            className={`h-7 w-7 ${presentation?.showPresentGrid ? 'bg-primary-light text-accent' : ''}`}
            title={t('ribbon.design.navigation.showPresenterGrid')}
            aria-label={t('ribbon.design.navigation.togglePresenterGrid')}
            onMouseDown={(e) => {
              e.preventDefault()
              onUpdatePresentation?.({ showPresentGrid: !presentation?.showPresentGrid })
            }}
            onKeyDown={(e) =>
              handleRibbonKeyboardActivation(e, () =>
                onUpdatePresentation?.({ showPresentGrid: !presentation?.showPresentGrid })
              )
            }
          >
            <Grid3x3 size={14} />
          </Button>
          <Button
            variant="icon"
            className={`h-7 w-7 ${presentation?.kioskMode ? 'bg-primary-light text-accent' : ''}`}
            title={t('ribbon.design.navigation.kioskMode')}
            aria-label={t('ribbon.design.navigation.toggleKiosk')}
            onMouseDown={(e) => {
              e.preventDefault()
              onUpdatePresentation?.({ kioskMode: !presentation?.kioskMode })
            }}
            onKeyDown={(e) =>
              handleRibbonKeyboardActivation(e, () =>
                onUpdatePresentation?.({ kioskMode: !presentation?.kioskMode })
              )
            }
          >
            <MonitorSmartphone size={14} />
          </Button>
          <Button
            variant="icon"
            className={`h-7 w-7 ${presenterTools.slideMenu ? 'bg-primary-light text-accent' : ''}`}
            title={t('ribbon.design.navigation.slideMenu')}
            aria-label={t('ribbon.design.navigation.toggleSlideMenu')}
            onMouseDown={(e) => {
              e.preventDefault()
              updatePresenterTool('slideMenu', !presenterTools.slideMenu)
            }}
            onKeyDown={(e) =>
              handleRibbonKeyboardActivation(e, () =>
                updatePresenterTool('slideMenu', !presenterTools.slideMenu)
              )
            }
          >
            <Menu size={14} />
          </Button>
        </div>
      </RibbonSection>
    </RibbonTabContentRow>
  )
}
