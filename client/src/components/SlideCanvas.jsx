import { useRef, useEffect, useState, useCallback, useMemo } from 'react'
import CanvasGridOverlay from './canvas/canvas-grid-overlay'
import CanvasRulers from './canvas/canvas-rulers'
import CanvasFooterOverlay from './canvas/canvas-footer-overlay-with-section-and-page-number'
import { useUIStore } from '../stores/ui-store'
import { useOutputPixelScale } from '../hooks/use-output-pixel-scale'
import CanvasContextMenu from './canvas/canvas-right-click-context-menu-for-slide-elements'
import {
  snapWithRef,
  getPersistentGuideStyle,
  getActiveGuideStyle,
} from './canvas/use-canvas-snapping-helpers-for-grid-and-smart-guides'
import {
  applyResize,
  getRotationAngle,
  applyResizeAspectRatio,
  clampToSlide,
} from './canvas/use-canvas-resize-rotate'
import useCanvasPointerInteraction from './canvas/use-canvas-pointer-interaction'
import useCanvasRubberBandSelection from './canvas/use-canvas-rubber-band-drag-selection'
import CanvasElement from './canvas/canvas-element-wrapper'
import CanvasSemanticInstanceTree from './canvas/canvas-semantic-instance-tree'
import { semanticElement } from '../utils/pptx-semantic-geometry-bridge'
import { semanticInstance } from 'revealjs-shared/src/pptx-semantic-records.js'
import { cn } from '../lib/utils'
import {
  DEFAULT_TOKENS,
  mergeTokens,
  resolveChartBackground,
  resolveConnectorGeometry,
  tokensToStyleObject,
} from 'revealjs-shared'
import { Lock } from 'lucide-react'
import SlideBackgroundFxCanvas from './canvas/slide-background-fx-canvas'
import {
  expandSelectionIdsForGroups,
  resolvePointerDownSelection,
} from '../utils/active-slide-selection'
import { computeCropCommitGeometry } from './canvas/image-crop-geometry'
import { usePinchZoom } from '../hooks/use-pinch-zoom'
import { PptxSourceFontProvider } from '../contexts/pptx-source-font-context'

function semanticTarget(document, element, selectedIds, childTarget) {
  if (!document || !element.pptxInstanceId || childTarget || selectedIds.includes(element.id))
    return element
  let instance = semanticInstance(document, element.pptxInstanceId)
  let target = instance
  while (
    instance &&
    instance.parentInstanceId !== null &&
    instance.parentInstanceId !== undefined
  ) {
    instance = semanticInstance(document, instance.parentInstanceId)
    if (instance && !instance.lineage?.paintOnly) target = instance
  }
  return target.id === element.pptxInstanceId ? element : semanticElement(document, target.id)
}

function getActiveSlideNavigationIdentity(slide) {
  return JSON.stringify([
    slide?.id ?? null,
    slide?.parentId ?? slide?.parentSlideId ?? null,
    slide?.verticalIndex ?? slide?.childIndex ?? null,
    slide?.childId ?? null,
  ])
}

function getBgStyle(bg) {
  if (!bg || bg.type === 'none')
    return { backgroundColor: 'var(--ns-bg, var(--bg-canvas-default, #ffffff))' }
  if (bg.type === 'color')
    return { backgroundColor: bg.color || 'var(--ns-bg, var(--bg-canvas-default, #ffffff))' }
  if (bg.type === 'gradient')
    return { background: bg.gradient || 'var(--ns-bg, var(--bg-canvas-default, #ffffff))' }
  if (bg.type === 'image' && bg.image)
    return {
      backgroundImage: `url(${bg.image})`,
      backgroundSize: bg.size || 'cover',
      backgroundPosition: bg.position || 'center',
    }
  // 'fx' backgrounds render via the FX canvas overlay; keep the container transparent.
  if (bg.type === 'fx') return { backgroundColor: bg.fx?.fallbackColor || '#0d0221' }
  return { backgroundColor: 'var(--bg-canvas-default, #ffffff)' }
}

// Lazy-loaded on first render to avoid 764KB in initial bundle
let _iconPathsCache = null

export default function SlideCanvas({
  editor,
  slide,
  pptxSemantic,
  pptxFieldContext,
  presentationId,
  fontRevision,
  designTokens,
  selectedElementIds,
  editingElementId,
  showGrid,
  gridSize = 40,
  resolution,
  showFooter,
  showPageNumbers,
  pageNumberFormat,
  pageNumber,
  totalSlides,
  sectionName,
  footerFontSize = 14,
  footerFontFamily = '-apple-system,sans-serif',
  footerColor = 'rgba(255,255,255,0.65)',
  footerInactiveColor = 'rgba(255,255,255,0.25)',
  smartGuidesEnabled = true,
  footerMode = 'basic',
  sequenceSections = [],
  activeSection = null,
  showRulers = false,
  persistentGuides = [],
  onAddGuide,
  onRemoveGuide,
  onToggleSelectElement,
  onStartEdit,
  onStopEdit,
  onUpdateElement,
  onUpdateElements,
  onDeleteElement,
  onDeleteSelectedElements: _onDeleteSelectedElements,
  onAddImage,
  onAddMedia,
  onOpenHtmlEditor,
  onOpenCodeEditor,
  onOpenLatexEditor,
  // Command callbacks (from useClipboard via EditorPage)
  onCopy,
  onCut,
  onPaste,
  onDuplicate,
  onGroup,
  onUngroup,
  onBlockedAction,
  masterEdit = false,
  safeArea,
}) {
  const SLIDE_W = resolution?.width || 960
  const SLIDE_H = resolution?.height || 540
  const activeSlideNavigationIdentity = getActiveSlideNavigationIdentity(slide)
  const containerRef = useRef(null)
  const canvasRef = useRef(null)
  const scale = useUIStore((s) => s.zoom)
  const outputPixelScale = useOutputPixelScale(scale)
  const setScale = useUIStore((s) => s.setAutoFitZoom)
  const setManualScale = useUIStore((s) => s.setZoom)
  const userZoomMode = useUIStore((s) => s.userZoomMode)
  const setUserZoomMode = useUIStore((s) => s.setUserZoomMode)
  const pendingDragRef = useRef(null)
  const draggingRef = useRef(null)
  const suppressCanvasClickRef = useRef(false)
  const [, forceUpdate] = useState(0)
  const showGridRef = useRef(showGrid)
  const selectedElementIdsRef = useRef(selectedElementIds)
  const gridSizeRef = useRef(gridSize)
  const [contextMenu, setContextMenu] = useState(null) // { elementId, x, y }
  const [cropMode, setCropMode] = useState(null) // { elementId, x, y, w, h }
  const cropDragRef = useRef(null) // { handle, startX, startY, startCrop, elW, elH }
  const pinchActiveRef = useRef(false)
  const setPinchActive = useCallback((isActive) => {
    pinchActiveRef.current = isActive
  }, [])
  const [dragOver, setDragOver] = useState(false)
  const [activeGuides, setActiveGuides] = useState([])
  const [elementPreview, setElementPreview] = useState({})
  const clearElementPreview = useCallback(() => setElementPreview({}), [])
  const scaleRef = useRef(scale)
  const smartGuidesRef = useRef(smartGuidesEnabled)
  const rubberBandRef = useRef(null) // { startX, startY, currentX, currentY }
  const [_rubberBand, setRubberBand] = useState(null) // render state
  const [iconPaths, setIconPaths] = useState(_iconPathsCache || {})
  const commitCropRef = useRef(null)

  // Lazy-load icon-paths.json on first mount (764KB saved from initial bundle)
  useEffect(() => {
    if (_iconPathsCache) return
    import('../../../shared/data/icon-paths.json').then((m) => {
      _iconPathsCache = m.default || m
      setIconPaths(_iconPathsCache)
    })
  }, [])

  // slideRef must be declared before all hooks that use it (fixes TDZ error)
  const slideRef = useRef(slide)
  useEffect(() => {
    slideRef.current = slide
  }, [slide])
  useEffect(() => {
    showGridRef.current = showGrid
  }, [showGrid])
  useEffect(() => {
    gridSizeRef.current = gridSize
  }, [gridSize])
  useEffect(() => {
    scaleRef.current = scale
  }, [scale])
  useEffect(() => {
    selectedElementIdsRef.current = selectedElementIds
  }, [selectedElementIds])
  useEffect(() => {
    smartGuidesRef.current = smartGuidesEnabled
  }, [smartGuidesEnabled])

  // Rubber-band selection hook — must be called before useCanvasPointerInteraction
  // (its helpers are passed into that hook)
  const {
    startRubberBand: rbStart,
    updateRubberBand: rbUpdate,
    endRubberBand: rbEnd,
    applyRubberBandSelection: rbApply,
  } = useCanvasRubberBandSelection({
    slide,
    onToggleSelectElement,
    rubberBandRef,
  })

  // Wire useCanvasPointerInteraction hook (Phase 2: replaces inline mouse listeners)
  const { startElementDrag, setCropDrag, startRubberBand, cancelActiveInteraction } =
    useCanvasPointerInteraction({
      scaleRef,
      showGridRef,
      gridSizeRef,
      smartGuidesRef,
      slideRef,
      pptxSemantic,
      selectedElementIdsRef,
      draggingRef,
      pendingDragRef,
      cropDragRef,
      rubberBandRef,
      onUpdateElement,
      onUpdateElements,
      onBlockedAction,
      snapToGrid: (v) =>
        showGridRef.current ? Math.round(v / gridSizeRef.current) * gridSizeRef.current : v,
      snapWithRef,
      getRotationAngle,
      applyResize,
      applyResizeAspectRatio,
      clampToSlide,
      startRubberBand: rbStart,
      updateRubberBand: rbUpdate,
      endRubberBand: rbEnd,
      applyRubberBandSelection: rbApply,
      setRubberBand,
      setActiveGuides,
      setElementPreview,
      clearElementPreview,
      forceUpdate,
      setSuppressCanvasClick: (v) => {
        suppressCanvasClickRef.current = v
      },
      setCropMode,
      slideW: SLIDE_W,
      slideH: SLIDE_H,
      pinchActiveRef,
      activeSlideIdentity: activeSlideNavigationIdentity,
    })
  const { containerProps: pinchProps } = usePinchZoom({
    containerRef,
    minZoom: 0.1,
    maxZoom: 4,
    onZoomChange: setManualScale,
    onPinchStart: cancelActiveInteraction,
    onPinchActiveChange: setPinchActive,
  })

  // Scale to fit container (skip auto-fit when user manually zoomed)
  useEffect(() => {
    const update = () => {
      if (!containerRef.current) return
      const { clientWidth: w, clientHeight: h } = containerRef.current
      const newScale = Math.max(Math.min((w - 24) / SLIDE_W, (h - 24) / SLIDE_H), 0.1)
      if (!userZoomMode) setScale(newScale)
    }
    update()
    const ro = new ResizeObserver(update)
    if (containerRef.current) ro.observe(containerRef.current)
    return () => ro.disconnect()
  }, [SLIDE_H, SLIDE_W, setScale, userZoomMode])

  // Keyboard shortcuts

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.defaultPrevented) return
      if (cropMode) {
        if (e.key === 'Enter') {
          commitCropRef.current?.()
          e.preventDefault()
        }
        if (e.key === 'Escape') {
          setCropMode(null)
          e.preventDefault()
        }
        return
      }
      if (editingElementId) {
        if (e.key === 'Escape') {
          onStopEdit()
          e.preventDefault()
          return
        }
        // Forward formatting shortcuts to TipTap — do NOT block them
        if (
          (e.ctrlKey || e.metaKey) &&
          ['b', 'i', 'u', 'z', 'y', '0'].includes(e.key.toLowerCase())
        ) {
          return // Let browser/TipTap handle
        }
        return // Block other keys when editing
      }
      if (selectedElementIds.length > 0) {
        if (e.key === 'Escape') {
          onToggleSelectElement(null, false)
          e.preventDefault()
        }
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [selectedElementIds, editingElementId, cropMode, onStopEdit, onToggleSelectElement])

  // Close context menu on outside click
  useEffect(() => {
    if (!contextMenu) return
    const close = () => setContextMenu(null)
    document.addEventListener('click', close)
    return () => document.removeEventListener('click', close)
  }, [contextMenu])

  const startCrop = (elementId) => {
    if (slide?.locked) return // Block crop on locked slides
    const element = slide?.elements?.find((el) => el.id === elementId)
    if (!element || element.locked) return
    // cropMode uses {x,y,w,h} as fractions of the CURRENT element box
    setCropMode({ elementId, x: 0, y: 0, w: 1, h: 1 })
    setContextMenu(null)
  }

  useEffect(() => {
    if (slide?.locked) setCropMode(null)
  }, [slide?.locked])

  const commitCrop = useCallback(() => {
    if (!cropMode) return
    const element = slide?.elements?.find((el) => el.id === cropMode.elementId)
    if (!element || element.locked || slide?.locked) return
    const { x: cx, y: cy } = cropMode

    // Pixel crop amounts relative to current element box
    const dx = Math.round(cx * element.width)
    const dy = Math.round(cy * element.height)
    const geometry = computeCropCommitGeometry(element, cropMode)

    // imageW/H = the absolute pixel size the image renders at (never changes after first crop)
    const imgW = element.imageW ?? element.width
    const imgH = element.imageH ?? element.height
    // imageOffsetX/Y = offset of image render origin relative to element top-left
    const offX = (element.imageOffsetX ?? 0) - dx
    const offY = (element.imageOffsetY ?? 0) - dy

    onUpdateElement(cropMode.elementId, {
      ...geometry,
      imageW: imgW,
      imageH: imgH,
      imageOffsetX: offX,
      imageOffsetY: offY,
      crop: null, // no longer used
    })
    setCropMode(null)
  }, [cropMode, slide, onUpdateElement])

  useEffect(() => {
    commitCropRef.current = commitCrop
  }, [commitCrop])

  // File drop on canvas
  const onDragOver = (e) => {
    if (!e.dataTransfer.types.includes('Files')) return
    e.preventDefault()
    setDragOver(true)
  }
  const onDragLeave = () => setDragOver(false)
  const onDrop = async (e) => {
    e.preventDefault()
    setDragOver(false)
    if (slide?.locked) return
    const files = Array.from(e.dataTransfer.files).filter(
      (f) =>
        f.type.startsWith('image/') || f.type.startsWith('video/') || f.type.startsWith('audio/')
    )
    const addMedia = onAddMedia || onAddImage
    if (!files.length || !addMedia) return
    const targetSlideId = slide?.id
    // Get drop position in slide coordinates
    let dropX = 130,
      dropY = 100
    if (canvasRef.current) {
      const rect = canvasRef.current.getBoundingClientRect()
      dropX = Math.round((e.clientX - rect.left) / scale)
      dropY = Math.round((e.clientY - rect.top) / scale)
    }
    for (const file of files) {
      await addMedia(file, dropX, dropY, targetSlideId)
    }
  }

  // Always apply token vars (merged DEFAULT + deck + per-slide override) so
  // 'auto' elements resolve to the historical hex out-of-box; frozen-hex
  // content ignores them harmlessly.
  const resolvedTokens = mergeTokens(mergeTokens(DEFAULT_TOKENS, designTokens), slide?.designTokens)
  const chartFallbackColor =
    slide?.background?.type === 'fx' ? '#0d0221' : resolvedTokens.colors?.bg
  const chartBackground = resolveChartBackground(slide?.background, chartFallbackColor)
  const sourceElements = slide?.elements
  const renderElements = useMemo(() => {
    const previewed = (sourceElements || []).map((element) => ({
      ...element,
      ...(elementPreview[element.id] || {}),
    }))
    const { effectiveLines } = resolveConnectorGeometry(previewed)
    return previewed.map((element) => effectiveLines.get(element.id) || element)
  }, [elementPreview, sourceElements])

  const canvasStyle = {
    width: SLIDE_W,
    height: SLIDE_H,
    transform: `scale(${scale})`,
    transformOrigin: 'center center',
    flexShrink: 0,
    position: 'relative',
    overflow: pptxSemantic ? 'hidden' : undefined,
    fontSize: '16px',
    outline: dragOver ? '3px dashed #6366f1' : 'none',
    ...tokensToStyleObject(resolvedTokens),
    ...getBgStyle(slide?.background),
  }

  return (
    <PptxSourceFontProvider
      presentationId={presentationId}
      pptxSemantic={pptxSemantic}
      fontRevision={fontRevision}
    >
      <div
        ref={containerRef}
        data-zoom={scale}
        className="tour-step-canvas bg-workspace w-full h-full touch-pan-x touch-pan-y flex items-center justify-center overflow-hidden relative"
        onWheel={(e) => {
          if (e.ctrlKey || e.metaKey) {
            e.preventDefault()
            const delta = e.deltaY > 0 ? -0.1 : 0.1
            setScale((s) => Math.max(0.1, Math.min(4, s + delta)))
            setUserZoomMode(true)
          }
        }}
        {...pinchProps}
      >
        {/* Rulers */}
        {showRulers && (
          <CanvasRulers
            scale={scale}
            slideWidth={SLIDE_W}
            slideHeight={SLIDE_H}
            onAddGuide={onAddGuide}
          />
        )}
        <div
          ref={canvasRef}
          data-testid="canvas-area"
          className={cn('slide-canvas shadow-lg')}
          tabIndex={-1}
          aria-label="Slide canvas"
          style={canvasStyle}
          onClick={(e) => {
            if (cropMode) return
            if (suppressCanvasClickRef.current) {
              suppressCanvasClickRef.current = false
              return
            }
            if (e.target === canvasRef.current) {
              onToggleSelectElement(null, false)
              onStopEdit()
            }
          }}
          onPointerDown={(e) => {
            if (slide?.locked || cropMode || pinchActiveRef.current) return
            if (e.target !== canvasRef.current || e.button !== 0 || !canvasRef.current) return
            const rect = canvasRef.current.getBoundingClientRect()
            startRubberBand(e, (e.clientX - rect.left) / scale, (e.clientY - rect.top) / scale)
          }}
          onContextMenu={(e) => e.preventDefault()}
          onDragOver={onDragOver}
          onDragLeave={onDragLeave}
          onDrop={onDrop}
        >
          {/* Locked slide overlay */}
          {slide?.locked && (
            <div
              className={cn(
                'absolute inset-0 z-[997] pointer-events-none flex items-center justify-center'
              )}
            >
              <span className="inline-flex items-center gap-1 text-white/30 text-sm select-none">
                <Lock size={14} aria-hidden="true" /> Slide Locked
              </span>
            </div>
          )}

          {/* Animated FX background (shared module; matches present/export). Pauses when slide locked. */}
          {slide?.background?.type === 'fx' && slide.background.fx && (
            <SlideBackgroundFxCanvas
              fx={slide.background.fx}
              width={SLIDE_W}
              height={SLIDE_H}
              active={!slide?.locked}
            />
          )}

          {/* Grid overlay */}
          <CanvasGridOverlay showGrid={showGrid} gridSize={gridSize} />
          {masterEdit && safeArea && (
            <div
              aria-label="Master safe area guide"
              className="absolute pointer-events-none border border-dashed border-amber-400"
              style={{
                left: safeArea.x,
                top: safeArea.y,
                width: safeArea.width,
                height: safeArea.height,
                zIndex: 996,
              }}
            >
              <span className="absolute -top-5 left-0 whitespace-nowrap text-xs text-amber-300">
                Safe area guide — content outside may be cropped
              </span>
            </div>
          )}

          {/* Persistent guide lines */}
          {persistentGuides.map((guide, i) => (
            <div
              key={`pg${i}`}
              role="button"
              tabIndex={0}
              aria-label={`Remove ${guide.axis === 'x' ? 'vertical' : 'horizontal'} guide at ${guide.position} pixels`}
              data-testid={`persistent-guide-${guide.axis}`}
              data-guide-index={i}
              className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              style={getPersistentGuideStyle(guide, SLIDE_W, SLIDE_H)}
              onDoubleClick={() => onRemoveGuide?.(i)}
              onKeyDown={(event) => {
                if (!['Enter', ' ', 'Delete', 'Backspace'].includes(event.key)) return
                event.preventDefault()
                onRemoveGuide?.(i)
              }}
              title="Double-click or press Enter/Delete to remove guide"
            />
          ))}

          {/* Smart guide lines */}
          {activeGuides.map((guide, i) => (
            <div
              key={`g${i}`}
              data-testid={`smart-guide-${guide.axis}`}
              style={getActiveGuideStyle(guide, SLIDE_W, SLIDE_H)}
            />
          ))}

          {/* Rubber-band selection */}
          {rubberBandRef.current && (
            <div
              style={{
                position: 'absolute',
                left: Math.min(rubberBandRef.current.startX, rubberBandRef.current.currentX),
                top: Math.min(rubberBandRef.current.startY, rubberBandRef.current.currentY),
                width: Math.abs(rubberBandRef.current.currentX - rubberBandRef.current.startX),
                height: Math.abs(rubberBandRef.current.currentY - rubberBandRef.current.startY),
                border: '1.5px dashed #6366f1',
                background: 'rgba(99, 102, 241, 0.08)',
                zIndex: 998,
                pointerEvents: 'none',
                borderRadius: 2,
              }}
            />
          )}

          <CanvasSemanticInstanceTree
            document={pptxSemantic}
            slide={{ ...slide, elements: renderElements }}
            preview={elementPreview}
            fieldContext={pptxFieldContext}
            renderElement={(element) => {
              const fixedMasterElement =
                !masterEdit && String(element.id || '').startsWith('layout-fixed:')
              const previewedElement = masterEdit ? { ...element, locked: false } : element
              return (
                <CanvasElement
                  key={element.id}
                  element={previewedElement}
                  outputPixelScale={outputPixelScale}
                  isSelected={selectedElementIds.includes(element.id)}
                  selectedElementCount={selectedElementIds.length}
                  isEditing={editingElementId === element.id}
                  isCropping={cropMode?.elementId === element.id}
                  cropState={cropMode?.elementId === element.id ? cropMode : null}
                  isDragging={draggingRef.current?.elementId === element.id}
                  slideLocked={Boolean(slide?.locked)}
                  editor={editor}
                  iconPaths={iconPaths}
                  slideBackground={chartBackground}
                  slideWidth={SLIDE_W}
                  slideHeight={SLIDE_H}
                  onPointerDown={(e, type, handle) => {
                    if (fixedMasterElement) return
                    if (cropMode || editingElementId === element.id || pinchActiveRef.current)
                      return
                    if (element.locked && !masterEdit && type === 'move') return
                    e.stopPropagation()
                    const dragElement = semanticTarget(
                      pptxSemantic,
                      element,
                      selectedElementIdsRef.current,
                      e.altKey
                    )
                    const extraTargets = pptxSemantic
                      ? [dragElement.id, ...selectedElementIdsRef.current]
                          .filter(
                            (id, i, ids) =>
                              ids.indexOf(id) === i &&
                              !slide.elements.some((el) => el.id === id) &&
                              semanticInstance(pptxSemantic, id)?.slideId === slide.id
                          )
                          .map((id) => semanticElement(pptxSemantic, id))
                      : []
                    const dragSlide = pptxSemantic
                      ? { ...slide, elements: [...slide.elements, ...extraTargets] }
                      : slide
                    const dragIds = pptxSemantic
                      ? selectedElementIdsRef.current.includes(dragElement.id) || e.shiftKey
                        ? selectedElementIdsRef.current
                        : [dragElement.id]
                      : resolvePointerDownSelection({
                          activeSlide: slide,
                          elementId: element.id,
                          currentSelectionIds: selectedElementIdsRef.current,
                          shiftKey: e.shiftKey,
                          type,
                        })
                    if (
                      !startElementDrag(e, dragElement.id, type, handle, dragSlide, scale, dragIds)
                    )
                      return
                    if (dragIds !== selectedElementIdsRef.current) {
                      selectedElementIdsRef.current = dragIds
                      onToggleSelectElement(dragElement.id, false)
                    }
                  }}
                  onClick={(e) => {
                    if (fixedMasterElement) return
                    e.stopPropagation()
                    if (suppressCanvasClickRef.current) {
                      suppressCanvasClickRef.current = false
                      return
                    }
                    if (!cropMode && editingElementId !== element.id) {
                      if (
                        selectedElementIdsRef.current.includes(element.id) &&
                        element.type === 'table' &&
                        !e.shiftKey
                      ) {
                        onStartEdit(element.id)
                      } else {
                        onToggleSelectElement(element.id, e.shiftKey)
                      }
                    }
                  }}
                  onDoubleClick={(e) => {
                    if (fixedMasterElement) return
                    if (slide?.locked) return
                    e.stopPropagation()
                    if (element.type === 'text' && editingElementId !== element.id)
                      onStartEdit(element.id)
                    else if (element.type === 'table' && editingElementId !== element.id)
                      onStartEdit(element.id)
                    else if (element.type === 'html') onOpenHtmlEditor?.(element.id)
                    else if (element.type === 'code') onOpenCodeEditor?.(element.id)
                    else if (element.type === 'latex') onOpenLatexEditor?.(element.id)
                  }}
                  onContextMenu={(e) => {
                    if (fixedMasterElement) return
                    e.preventDefault()
                    e.stopPropagation()
                    const target = semanticTarget(
                      pptxSemantic,
                      element,
                      selectedElementIdsRef.current,
                      e.altKey
                    )
                    const contextSelectionIds = selectedElementIdsRef.current.includes(target.id)
                      ? selectedElementIdsRef.current
                      : expandSelectionIdsForGroups(slide, [target.id])
                    if (!selectedElementIdsRef.current.includes(target.id)) {
                      selectedElementIdsRef.current = contextSelectionIds
                      onToggleSelectElement(target.id, false)
                    }
                    setContextMenu({
                      elementId: target.id,
                      elementType: target.type,
                      contextSelectionIds,
                      x: e.clientX,
                      y: e.clientY,
                    })
                  }}
                  onStopEdit={onStopEdit}
                  onCropHandleDown={(handle, clientX, clientY, pointerId, captureTarget) => {
                    if (pinchActiveRef.current) return
                    const el = slide?.elements?.find((item) => item.id === element.id)
                    if (!el) return
                    setCropDrag(
                      handle,
                      clientX,
                      clientY,
                      { x: cropMode.x, y: cropMode.y, w: cropMode.w, h: cropMode.h },
                      el.width,
                      el.height,
                      el.rotation || 0,
                      pointerId,
                      captureTarget
                    )
                  }}
                  onCommitCrop={commitCrop}
                  onUpdateElement={onUpdateElement}
                  onDeleteElement={onDeleteElement}
                  onStartEdit={onStartEdit}
                />
              )
            }}
          />

          {/* Footer overlay */}
          <CanvasFooterOverlay
            showFooter={showFooter}
            showPageNumbers={showPageNumbers}
            pageNumber={pageNumber}
            totalSlides={totalSlides}
            sectionName={sectionName}
            footerFontSize={footerFontSize}
            footerFontFamily={footerFontFamily}
            footerColor={footerColor}
            footerInactiveColor={footerInactiveColor}
            footerMode={footerMode}
            sequenceSections={sequenceSections}
            activeSection={activeSection}
            pageNumberFormat={pageNumberFormat}
          />

          {/* Drop hint */}
          {dragOver && (
            <div
              style={{
                position: 'absolute',
                inset: 0,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                pointerEvents: 'none',
                zIndex: 999,
                background: 'rgba(99,102,241,0.08)',
                fontSize: '16px',
                color: 'rgba(255,255,255,0.7)',
                fontFamily: 'sans-serif',
              }}
            >
              Drop image here
            </div>
          )}
        </div>

        {/* Context menu */}
        <CanvasContextMenu
          contextMenu={contextMenu}
          slide={slide}
          pptxSemantic={pptxSemantic}
          onCopy={onCopy}
          onCut={onCut}
          onPaste={onPaste}
          onDuplicate={onDuplicate}
          onGroup={pptxSemantic ? onGroup : undefined}
          onUngroup={pptxSemantic ? onUngroup : undefined}
          onDeleteElement={onDeleteElement}
          onUpdateElement={onUpdateElement}
          onStartCrop={startCrop}
          onClose={() => setContextMenu(null)}
        />
      </div>
    </PptxSourceFontProvider>
  )
}
