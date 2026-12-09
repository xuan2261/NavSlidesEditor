import { useRef, useState } from 'react'
import { Zap, Timer, Play, ChevronDown, RotateCcw } from 'lucide-react'
import RibbonSection from './ribbon-section'
import RibbonTabContentRow from './ribbon-tab-content-row'
import { Button } from '../ui'
import RibbonFloatingOverlay from './ribbon-floating-overlay'
import { handleRibbonKeyboardActivation } from './ribbon-keyboard-activation'
import { useUiTranslation } from '../../i18n/ui-locale'
import { getLocalizedTransitionLabel } from '../../i18n/catalog-labels'

const TRANSITIONS = ['none', 'fade', 'slide', 'convex', 'concave', 'zoom']

const SPEEDS = ['default', 'fast', 'slow']

const DIRECTIONS = ['default', 'left', 'right', 'up', 'down']

const clampDuration = (value) => Math.min(10000, Math.max(0, parseInt(value, 10) || 0))

function TransitionPicker({ open, anchorRef, current, onSelect, onClose }) {
  const { t } = useUiTranslation()
  return (
    <RibbonFloatingOverlay
      open={open}
      anchorRef={anchorRef}
      onClose={onClose}
      dataRibbonPopup="transition-picker"
      className="bg-card border border-border rounded-lg p-2 shadow-xl w-[160px]"
    >
      <div className="text-[10px] font-semibold text-text-primary mb-1.5">
        {t('ribbon.transitions.controls.pickerTitle')}
      </div>
      <div className="flex flex-col gap-0.5">
        {TRANSITIONS.map((transitionType) => (
          <button
            key={transitionType}
            className={`px-2 py-1 rounded text-[11px] capitalize text-left cursor-pointer transition-colors
              ${current === transitionType ? 'bg-primary text-primary-foreground' : 'hover:bg-secondary text-text-primary'}`}
            onMouseDown={(e) => {
              e.preventDefault()
              onSelect(transitionType)
            }}
            onKeyDown={(e) => handleRibbonKeyboardActivation(e, () => onSelect(transitionType))}
          >
            {getLocalizedTransitionLabel(transitionType, transitionType, t)}
          </button>
        ))}
      </div>
    </RibbonFloatingOverlay>
  )
}

export default function TransitionsTabContent({
  presentation,
  slide,
  onUpdatePresentation,
  onUpdateSlide,
  onPreviewTransition,
}) {
  const { t } = useUiTranslation()
  const [showPicker, setShowPicker] = useState(false)
  const transitionTriggerRef = useRef(null)

  const hasSlideOverride = slide?.transition != null
  const currentTransition = slide?.transition || presentation?.transition || 'slide'
  const currentDirection = slide?.transitionDirection || 'default'
  const currentDuration = slide?.transitionDuration ?? ''
  const currentSpeed = presentation?.transitionSpeed || 'default'
  const autoSlide = presentation?.autoSlide || 0
  const updateTransition = (transition) => {
    if (onUpdateSlide && slide) onUpdateSlide({ transition })
    else onUpdatePresentation?.({ transition })
  }
  const clearSlideOverride = () => {
    onUpdateSlide?.({
      transition: undefined,
      transitionDirection: undefined,
      transitionDuration: undefined,
    })
  }

  return (
    <RibbonTabContentRow>
      <RibbonSection
        label={t('ribbon.transitions.sections.transition')}
        popupId="transition"
        className="border-r border-border"
      >
        <div className="relative">
          <Button
            variant="ribbon"
            className="h-7"
            ref={transitionTriggerRef}
            title={t('ribbon.transitions.controls.slideTransition')}
            aria-label={t('ribbon.transitions.controls.changeTransition')}
            disabled={Boolean(slide?.locked)}
            onMouseDown={(e) => {
              e.preventDefault()
              setShowPicker((v) => !v)
            }}
            onKeyDown={(e) => handleRibbonKeyboardActivation(e, () => setShowPicker((v) => !v))}
          >
            <Zap size={14} />
            <span className="text-[11px] capitalize hidden lg:inline">
              {getLocalizedTransitionLabel(currentTransition, currentTransition, t)}
            </span>
            <ChevronDown size={10} />
          </Button>
          {showPicker && !slide?.locked && (
            <TransitionPicker
              open={showPicker}
              anchorRef={transitionTriggerRef}
              current={currentTransition}
              onSelect={(transitionType) => {
                updateTransition(transitionType)
                setShowPicker(false)
              }}
              onClose={() => setShowPicker(false)}
            />
          )}
        </div>
        {slide && onUpdateSlide && (
          <Button
            variant="icon"
            className={`h-7 w-7 ${hasSlideOverride ? 'bg-primary-light text-accent' : ''}`}
            title={t('ribbon.transitions.controls.useDefaultTitle')}
            aria-label={t('ribbon.transitions.controls.useDefaultAria')}
            disabled={Boolean(slide?.locked)}
            onMouseDown={(e) => {
              e.preventDefault()
              clearSlideOverride()
            }}
            onKeyDown={(e) => handleRibbonKeyboardActivation(e, clearSlideOverride)}
          >
            <RotateCcw size={14} />
          </Button>
        )}
      </RibbonSection>

      {slide && onUpdateSlide && (
        <RibbonSection
          label={t('ribbon.transitions.sections.slide')}
          popupId="slide"
          className="border-r border-border"
        >
          <div className="flex items-center gap-1">
            <select
              className="h-7 rounded border border-border bg-secondary px-1 text-[11px] text-text-primary outline-none focus:border-accent"
              value={currentDirection}
              onMouseDown={(e) => e.stopPropagation()}
              onChange={(e) => onUpdateSlide({ transitionDirection: e.target.value })}
              aria-label={t('ribbon.transitions.controls.directionAria')}
              disabled={Boolean(slide?.locked)}
            >
              {DIRECTIONS.map((direction) => (
                <option key={direction} value={direction}>
                  {t(`ribbon.transitions.directions.${direction}`)}
                </option>
              ))}
            </select>
            <input
              type="number"
              className="w-14 rounded border border-border bg-secondary px-1 py-0.5 text-[11px] text-text-primary text-center focus:border-accent focus:outline-none"
              value={currentDuration}
              min={0}
              max={10000}
              placeholder={t('ribbon.transitions.controls.durationPlaceholder')}
              onMouseDown={(e) => e.stopPropagation()}
              onChange={(e) => onUpdateSlide({ transitionDuration: clampDuration(e.target.value) })}
              aria-label={t('ribbon.transitions.controls.durationAria')}
              disabled={Boolean(slide?.locked)}
            />
          </div>
        </RibbonSection>
      )}

      <RibbonSection
        label={t('ribbon.transitions.sections.speed')}
        popupId="speed"
        className="border-r border-border"
      >
        <div className="flex items-center gap-0.5">
          {SPEEDS.map((value) => {
            const label = t(`ribbon.transitions.speeds.${value}`)
            return (
              <Button
                key={value}
                variant="ribbon"
                className={`h-7 px-2 text-[11px] ${currentSpeed === value ? 'bg-primary-light text-accent' : ''}`}
                title={t('ribbon.transitions.controls.speedTitle', { label })}
                aria-label={t('ribbon.transitions.controls.setSpeedAria', { label })}
                onMouseDown={(e) => {
                  e.preventDefault()
                  onUpdatePresentation?.({ transitionSpeed: value })
                }}
                onKeyDown={(e) =>
                  handleRibbonKeyboardActivation(e, () =>
                    onUpdatePresentation?.({ transitionSpeed: value })
                  )
                }
              >
                {label}
              </Button>
            )
          })}
        </div>
      </RibbonSection>

      <RibbonSection
        label={t('ribbon.transitions.sections.autoAdvance')}
        popupId="auto-advance"
        className="border-r border-border"
      >
        <div className="flex items-center gap-1">
          <Button
            variant="ribbon"
            className={`h-7 ${autoSlide ? 'bg-primary-light text-accent' : ''}`}
            title={t('ribbon.transitions.controls.autoAdvanceTitle')}
            aria-label={t('ribbon.transitions.controls.toggleAutoAdvance')}
            aria-pressed={!!autoSlide}
            onMouseDown={(e) => {
              e.preventDefault()
              onUpdatePresentation?.({ autoSlide: autoSlide ? 0 : 5000 })
            }}
            onKeyDown={(e) =>
              handleRibbonKeyboardActivation(e, () =>
                onUpdatePresentation?.({ autoSlide: autoSlide ? 0 : 5000 })
              )
            }
          >
            <Timer size={14} />
            <span className="text-[11px] hidden lg:inline">
              {autoSlide ? t('common.on') : t('common.off')}
            </span>
          </Button>
          {autoSlide > 0 && (
            <div className="flex items-center gap-1">
              <input
                type="number"
                className="w-12 rounded border border-border bg-secondary px-1 py-0.5 text-[11px] text-text-primary text-center focus:border-accent focus:outline-none"
                value={Math.round(autoSlide / 1000)}
                onChange={(e) =>
                  onUpdatePresentation?.({
                    autoSlide: Math.max(1, parseInt(e.target.value) || 5) * 1000,
                  })
                }
                min={1}
                max={120}
                aria-label={t('ribbon.transitions.controls.intervalAria')}
              />
              <span className="text-[10px] text-text-muted">
                {t('ribbon.transitions.controls.secondsUnit')}
              </span>
            </div>
          )}
        </div>
      </RibbonSection>

      <RibbonSection label={t('ribbon.transitions.sections.preview')} popupId="preview">
        <Button
          variant="ribbon"
          className="h-7"
          title={t('ribbon.transitions.controls.previewTransition')}
          aria-label={t('ribbon.transitions.controls.previewTransition')}
          onClick={() => onPreviewTransition?.()}
        >
          <Play size={14} />
          <span className="text-[11px] hidden lg:inline">{t('common.preview')}</span>
        </Button>
      </RibbonSection>
    </RibbonTabContentRow>
  )
}
