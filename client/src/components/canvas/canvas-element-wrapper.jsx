import { useRef, useEffect, useLayoutEffect } from 'react'
import { EditorContent } from '@tiptap/react'
import hljs from '../../utils/hljs-editor'
import katex from 'katex'
import {
  normalizeImageAccessibility,
  normalizeMediaAccessibility,
  resolveColorField,
  MEDIA_CAPTION_STYLE,
  MEDIA_CAPTION_TEXT_STYLE,
} from 'revealjs-shared'
import { buildSandboxFrameDocument } from 'revealjs-shared/src/education/html-sandbox-policy.js'
import { attachMediaPlayback } from 'revealjs-shared/src/media-playback.js'
import { sanitizeRichTextHtml } from 'revealjs-shared/src/content-safety.js'
import { attachNativeTabLayout } from 'revealjs-shared/src/native-tab-layout.js'
import { EMU_TO_CSS } from '../../utils/pptx-semantic-geometry-bridge'
import { sanitizeMediaSrc } from '../../utils/url-safety'
import { resolveVideoSrc } from '../../utils/migrate-video-src'
import { getElementRenderer, CropOverlay } from './element-renderers/registry'
import ImageCitation from './element-renderers/image-citation'
import { HANDLE_STYLES } from './use-canvas-resize-rotate'
import PluginSandbox from '../../plugins/plugin-sandbox'
import { isPluginElementType } from '../../plugins'
import { buildMermaidEmbedContent } from '../../hooks/use-element-creation'
import { getKeyboardNudgeStep } from '../../utils/keyboard-nudge'
import { isInteractiveKeyboardTarget } from '../../utils/interactive-keyboard-target'
import { applyMove } from './use-canvas-pointer-interaction'
import { useEditorStore } from '../../stores/editor-store'
import pictureRenderer from 'revealjs-shared/src/pptx-picture-svg.js'
import { usePptxSourceFonts } from '../../hooks/use-pptx-source-fonts'
import { textBoxSvgString } from 'revealjs-shared/src/pptx-textbox-svg.js'

function isLinePathEvent(element, event) {
  if (element.type !== 'line') return true
  return event.target?.tagName?.toLowerCase() === 'path'
}

function getElementAccessibleName(element) {
  const typeLabel = `${String(element.type || 'slide')} element`
  const rawContent =
    element.type === 'text'
      ? element.content
      : element.type === 'shape'
        ? element.text
        : ['code', 'markdown', 'latex', 'html'].includes(element.type)
          ? element.content
          : element.alt || element.title || element.name
  const content = String(rawContent || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60)
  const connectionState =
    element.type === 'line' && element.connections
      ? `connected ${[element.connections.start && 'start', element.connections.end && 'end'].filter(Boolean).join(' and ')}`
      : ''
  return [typeLabel, content && `"${content}"`, connectionState, element.locked && 'locked']
    .filter(Boolean)
    .join(', ')
}

function isTextEditableElement(element) {
  return ['text', 'table'].includes(element.type)
}

function importedTextInsetStyles(element) {
  const insets = element?._pptxImportMeta?.textInsets
  if (!insets) return null
  const unitScale = element._pptxImportMeta.textInsetsUnit === 'px' ? 1 : 96 / 72
  const side = (value, maxDimension) => {
    const raw = Number(value)
    if (!Number.isFinite(raw)) return null
    const max = Math.min(
      Number.isFinite(maxDimension) && maxDimension >= 0 ? maxDimension / 2 : 96,
      96
    )
    return `${Math.min(Math.round(Math.max(0, raw) * unitScale * 10) / 10, max)}px`
  }
  return {
    paddingLeft: side(insets.left, element.width),
    paddingRight: side(insets.right, element.width),
    paddingTop: side(insets.top, element.height),
    paddingBottom: side(insets.bottom, element.height),
  }
}

function importedTextWrapStyles(element) {
  return element?._pptxImportMeta
    ? { overflowWrap: 'anywhere', wordBreak: 'normal', whiteSpace: 'pre-wrap' }
    : null
}

function importedFontSize(element) {
  const fit = Number(element?._pptxImportMeta?.fitFontSizePx)
  return Number.isFinite(fit) && fit > 0 ? fit : element.fontSize || 16
}

function getActiveCodeWalkthroughStep(element) {
  const steps = Array.isArray(element?.walkthroughSteps) ? element.walkthroughSteps : []
  if (!steps.length) return null
  const index = Number.isInteger(element.defaultStepIndex) ? element.defaultStepIndex : 0
  return steps[Math.min(Math.max(index, 0), steps.length - 1)] || null
}

function isLineInStep(lineNumber, step) {
  if (!step) return false
  const start = Math.max(1, Number(step.startLine) || 1)
  const end = Math.max(start, Number(step.endLine) || start)
  return lineNumber >= start && lineNumber <= end
}

function getCodeLineStyle(highlighted) {
  return {
    display: 'block',
    margin: '0 -14px',
    padding: '0 14px',
    background: highlighted ? 'rgba(250, 204, 21, 0.18)' : undefined,
    boxShadow: highlighted ? 'inset 3px 0 0 #facc15' : undefined,
  }
}

function highlightCodeLine(line, language) {
  const source = line || ' '
  const safeLanguage = hljs.getLanguage(language) ? language : 'plaintext'
  return hljs.highlight(source, { language: safeLanguage }).value
}

function renderHighlightedCodeLines(element) {
  const language = element.language || 'plaintext'
  const step = getActiveCodeWalkthroughStep(element)
  const lines = String(element.content || '').split('\n')
  return lines.map((line, index) => {
    const lineNumber = index + 1
    const highlighted = isLineInStep(lineNumber, step)
    return (
      <span
        key={lineNumber}
        data-code-line={lineNumber}
        data-walkthrough-active={highlighted ? 'true' : undefined}
        style={getCodeLineStyle(highlighted)}
        dangerouslySetInnerHTML={{
          __html: highlightCodeLine(line, language),
        }}
      />
    )
  })
}

export default function CanvasElement({
  element,
  outputPixelScale = 1,
  isSelected,
  selectedElementCount = isSelected ? 1 : 0,
  isEditing,
  isCropping,
  cropState,
  isDragging,
  slideLocked = false,
  editor,
  onPointerDown,
  onClick,
  onDoubleClick,
  onContextMenu,
  onCropHandleDown,
  onCommitCrop,
  onUpdateElement,
  onDeleteElement: _onDeleteElement,
  onStartEdit,
  iconPaths,
  slideBackground,
  slideWidth = 960,
  slideHeight = 540,
}) {
  const { fontRuntime } = usePptxSourceFonts()
  const pointEditing =
    useEditorStore((state) => state.geometryPointEditingElementId === element.id) &&
    isSelected &&
    selectedElementCount === 1 &&
    (element.pptxGeometry?.kind === 'custom' || element.pptxGeometry?.connector !== undefined) &&
    !element.locked &&
    !slideLocked
  const contentRef = useRef(null)
  const wrapperRef = useRef(null)
  useLayoutEffect(
    () => () => {
      const wrapper = wrapperRef.current
      if (wrapper && document.activeElement === wrapper) {
        wrapper.closest('.slide-canvas')?.focus()
      }
    },
    []
  )
  const mediaRef = useRef(null)
  useLayoutEffect(() => {
    if (!wrapperRef.current || !['text', 'shape'].includes(element.type)) return
    if (!String(element.content || element.textHtml || '').includes('--pptx-tab-stops')) return
    return attachNativeTabLayout(wrapperRef.current)
  }, [element.content, element.textHtml, element.type, isEditing])

  // Render KaTeX math in preview
  useEffect(() => {
    if (isEditing || !contentRef.current) return
    contentRef.current.querySelectorAll('span[data-math-latex]').forEach((el) => {
      if (el.getAttribute('data-katex-done')) return
      try {
        katex.render(el.getAttribute('data-math-latex'), el, {
          throwOnError: false,
          displayMode: el.getAttribute('data-math-display') === 'true',
        })
        el.setAttribute('data-katex-done', '1')
        // eslint-disable-next-line unused-imports/no-unused-vars
      } catch (e) {}
    })
  }, [element.content, isEditing])

  useEffect(() => {
    if (!['video', 'audio'].includes(element.type) || !mediaRef.current) return
    return attachMediaPlayback(mediaRef.current, {
      startTime: element.startTime,
      endTime: element.endTime,
      loop: element.loop,
      playbackRate: element.playbackRate,
      volume: element.volume,
    })
  }, [
    element.src,
    element.videoUrl,
    element.startTime,
    element.endTime,
    element.loop,
    element.playbackRate,
    element.volume,
    element.type,
  ])

  const importedTextCanOverflow =
    element.type === 'text' && element?._pptxImportMeta?.textFit === 'wrap'
  const elementWrapperStyle = {
    position: 'absolute',
    left: element.x,
    top: element.y,
    width: element.width,
    height: element.height,
    zIndex: element.zIndex || 1,
    pointerEvents: element.type === 'semantic-group' ? 'none' : 'auto',
    touchAction: 'none',
    outline: element.locked
      ? '2px solid var(--warning, #f59e0b)'
      : (isSelected || isEditing) && !isCropping
        ? '2px solid var(--selection)'
        : isCropping
          ? '2px solid var(--warning, #f59e0b)'
          : undefined,
    cursor: isCropping
      ? 'crosshair'
      : isEditing
        ? 'text'
        : isDragging
          ? 'grabbing'
          : element.locked || slideLocked
            ? 'not-allowed'
            : 'grab',
    userSelect: isEditing ? 'text' : 'none',
    overflow:
      element._semanticLocal ||
      isSelected ||
      isEditing ||
      isCropping ||
      element.type === 'line' ||
      element.type === 'timeline' ||
      importedTextCanOverflow ||
      (element.type === 'image' && Boolean(element.citationText || element.citationLink)) ||
      ((element.type === 'video' || element.type === 'audio') &&
        Boolean(element.transcript || element.audioDescription))
        ? 'visible'
        : 'hidden',
    boxSizing: 'border-box',
    borderRadius:
      (element.type === 'image' || element.type === 'code') && element.borderRadius
        ? element.borderRadius
        : undefined,
    transform: element.rotation ? `rotate(${element.rotation}deg)` : undefined,
    boxShadow:
      element.shadowBlur || element.shadowX || element.shadowY
        ? `${element.shadowX || 0}px ${element.shadowY || 0}px ${element.shadowBlur || 0}px ${element.shadowColor || 'rgba(0,0,0,0.5)'}`
        : undefined,
  }
  const textInsetStyles = importedTextInsetStyles(element)
  const textWrapStyles = importedTextWrapStyles(element)
  const textElementStyle = {
    color: resolveColorField(element.textColor, 'text', 'textColor') || 'white',
    fontFamily: element.fontFamily,
    fontSize: importedFontSize(element),
    lineHeight: element.lineHeight,
  }
  const textPadding = element?._pptxImportMeta ? 0 : '8px 12px'
  const textPreviewStyle = {
    width: '100%',
    height: '100%',
    overflow: importedTextCanOverflow ? 'visible' : 'hidden',
    padding: textPadding,
    boxSizing: 'border-box',
    ...textElementStyle,
    ...textWrapStyles,
    ...textInsetStyles,
  }
  const editorContentStyle = {
    width: '100%',
    height: '100%',
    boxSizing: 'border-box',
    ...textElementStyle,
    ...textWrapStyles,
    ...textInsetStyles,
  }
  const imageBorderWidth = Number(element.borderWidth)
  const imageWrapperStyle = {
    position: 'relative',
    width: '100%',
    height: '100%',
    overflow: isCropping ? 'visible' : 'hidden',
    borderRadius: isCropping ? undefined : element.borderRadius || undefined,
    border:
      Number.isFinite(imageBorderWidth) && imageBorderWidth > 0
        ? `${imageBorderWidth}px solid ${element.borderColor || '#000000'}`
        : undefined,
    boxSizing: 'border-box',
  }
  const sourceCropData =
    element.type === 'image' && element._pptxImportMeta?.sourceCrop
      ? element._pptxImportMeta.cropData
      : null
  const handleKeyboardAction = (event) => {
    if (isInteractiveKeyboardTarget(event.target) || isCropping) return
    const key = event.key
    if (
      ![
        'Enter',
        ' ',
        'F2',
        'Delete',
        'Backspace',
        'ArrowUp',
        'ArrowDown',
        'ArrowLeft',
        'ArrowRight',
        'Escape',
      ].includes(key)
    ) {
      return
    }

    if ((key === 'Enter' || key === ' ') && !isSelected) {
      event.preventDefault()
      onClick?.({ ...event, shiftKey: false, stopPropagation: () => event.stopPropagation() })
      return
    }

    if (
      (key === 'Enter' || key === 'F2') &&
      isSelected &&
      !slideLocked &&
      isTextEditableElement(element)
    ) {
      event.preventDefault()
      onStartEdit?.(element.id)
      return
    }

    const nudges = {
      ArrowUp: { x: 0, y: -1 },
      ArrowDown: { x: 0, y: 1 },
      ArrowLeft: { x: -1, y: 0 },
      ArrowRight: { x: 1, y: 0 },
    }
    const nudge = nudges[key]
    if (nudge && isSelected && !element.locked && !slideLocked) {
      if (selectedElementCount > 1) return
      event.preventDefault()
      const step = getKeyboardNudgeStep(event.shiftKey)
      onUpdateElement?.(
        element.id,
        element._semanticLocal
          ? {
              semanticWorldOperation: [
                1,
                0,
                0,
                1,
                (nudge.x * step) / EMU_TO_CSS,
                (nudge.y * step) / EMU_TO_CSS,
              ],
            }
          : applyMove(
              element,
              nudge.x * step,
              nudge.y * step,
              Number(slideWidth),
              Number(slideHeight)
            )
      )
    }
  }
  const cropDiagnostics = sourceCropData
    ? {
        'data-pptx-crop-intent': 'source-crop',
        'data-pptx-crop-data': JSON.stringify(sourceCropData),
      }
    : {}
  const htmlFrameStyle = {
    width: '100%',
    height: '100%',
    border: 'none',
    display: 'block',
    pointerEvents:
      isSelected && !isDragging && element.embedKind !== 'neural-net' ? 'auto' : 'none',
  }
  const codeBlockStyle = {
    margin: 0,
    padding: '10px 14px',
    width: '100%',
    height: '100%',
    overflow: 'hidden',
    boxSizing: 'border-box',
    fontFamily: "'Fira Code','JetBrains Mono','Courier New',monospace",
    fontSize: element.fontSize || 14,
    lineHeight: 1.5,
    borderRadius: element.borderRadius || 0,
  }
  // Opacity is applied to the element-CONTENT layer only, so selection chrome
  // (outline, resize/rotation handles, badges) stays fully opaque.
  const contentOpacity =
    !element.pptxPicture && element.opacity !== undefined && element.opacity !== 1
      ? element.opacity
      : undefined
  const contentLayerStyle = {
    position: 'absolute',
    inset: 0,
    width: '100%',
    height: '100%',
    opacity: contentOpacity,
  }
  // Flip targets the <img>, not the wrapper, so handles aren't mirrored; composes
  // with the wrapper's rotation rather than canceling it.
  const imageFlipTransform =
    [element.flipH ? 'scaleX(-1)' : '', element.flipV ? 'scaleY(-1)' : '']
      .filter(Boolean)
      .join(' ') || undefined
  const videoStyle = {
    width: '100%',
    height: '100%',
    objectFit: element.objectFit || 'contain',
    display: 'block',
    pointerEvents: isSelected && !isDragging ? 'auto' : 'none',
  }
  const audioWrapperStyle = {
    width: '100%',
    height: '100%',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    background: 'rgba(0,0,0,0.2)',
    borderRadius: 4,
  }
  const audioControlStyle = {
    width: '90%',
    pointerEvents: isSelected && !isDragging ? 'auto' : 'none',
  }
  const fragmentBadgeStyle = {
    position: 'absolute',
    top: -20,
    left: 0,
    zIndex: 101,
    pointerEvents: 'none',
    background: 'var(--selection-muted)',
    color: 'white',
    fontSize: '10px',
    fontFamily: 'sans-serif',
    padding: '2px 6px',
    borderRadius: 3,
    userSelect: 'none',
    whiteSpace: 'nowrap',
  }
  const groupBadgeStyle = {
    position: 'absolute',
    top: -20,
    right: 0,
    zIndex: 101,
    pointerEvents: 'none',
    background: 'var(--accent)',
    color: 'white',
    fontSize: '9px',
    fontFamily: 'sans-serif',
    padding: '1px 5px',
    borderRadius: 3,
    userSelect: 'none',
  }
  const hotspotBadgeStyle = {
    position: 'absolute',
    bottom: -20,
    left: 0,
    zIndex: 101,
    pointerEvents: 'none',
    background: 'var(--accent)',
    color: 'white',
    fontSize: '9px',
    fontFamily: 'sans-serif',
    padding: '1px 5px',
    borderRadius: 3,
    userSelect: 'none',
  }
  const getResizeHandleStyle = (handleStyle) => ({
    position: 'absolute',
    width: 10,
    height: 10,
    background: 'var(--selection)',
    border: '2px solid white',
    borderRadius: 2,
    zIndex: 100,
    touchAction: 'none',
    pointerEvents: 'auto',
    ...handleStyle,
  })
  const rotationGuideStyle = {
    position: 'absolute',
    top: -30,
    left: '50%',
    transform: 'translateX(-50%)',
    width: 1,
    height: 20,
    background: 'var(--selection)',
    zIndex: 100,
    pointerEvents: 'none',
  }
  const rotationHandleStyle = {
    position: 'absolute',
    top: -40,
    left: '50%',
    transform: 'translateX(-50%)',
    width: 14,
    height: 14,
    borderRadius: '50%',
    background: 'var(--selection)',
    border: '2px solid white',
    zIndex: 100,
    cursor: 'grab',
    pointerEvents: 'auto',
  }

  return (
    <div
      ref={wrapperRef}
      className="element-wrapper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-workspace"
      data-testid={`slide-element-${element.id}`}
      data-element-id={element.id}
      data-element-type={element.type}
      role="group"
      tabIndex={0}
      aria-label={getElementAccessibleName(element)}
      data-selected={isSelected ? 'true' : 'false'}
      {...cropDiagnostics}
      style={elementWrapperStyle}
      onKeyDown={handleKeyboardAction}
      onPointerDown={(e) => {
        if (e.button !== 0 || !isLinePathEvent(element, e)) return
        if (
          (element.type === 'audio' || element.type === 'video') &&
          e.target?.closest?.('audio,video,.ns-media-transcript summary')
        )
          return
        if (isEditing) {
          e.stopPropagation()
          return
        }
        if (!isCropping) onPointerDown(e, 'move', null)
      }}
      onClick={(e) => {
        if (!isLinePathEvent(element, e)) return
        // Presentation actions and preview rich-text links must not navigate while editing.
        if (e.target?.closest?.('a')) e.preventDefault()
        if (!isEditing) onClick(e)
        else e.stopPropagation()
      }}
      onDoubleClick={onDoubleClick}
      onContextMenu={(e) => {
        if (!isLinePathEvent(element, e)) return
        onContextMenu(e)
      }}
    >
      <div data-element-content style={contentLayerStyle}>
        {element.type === 'text' &&
          !isEditing &&
          element.pptxTextDocument &&
          (() => {
            try {
              return (
                <div
                  className="slide-text-content"
                  style={{ width: '100%', height: '100%', overflow: 'visible' }}
                  dangerouslySetInnerHTML={{
                    __html: textBoxSvgString(element, {
                      fontRuntime,
                      theme: element.pptxTextTheme,
                    }),
                  }}
                />
              )
            } catch (error) {
              return (
                <div
                  role="alert"
                  data-component-id={error.componentId || element.pptxTextDocument.componentId}
                  data-render-error={error.code}
                  style={{
                    width: '100%',
                    height: '100%',
                    overflow: 'hidden',
                    fontSize: 12,
                    lineHeight: 1.3,
                  }}
                >
                  {error.message}
                </div>
              )
            }
          })()}
        {element.type === 'text' && !isEditing && !element.pptxTextDocument && (
          <div
            ref={contentRef}
            className="slide-text-content ProseMirror-preview"
            style={textPreviewStyle}
            dangerouslySetInnerHTML={{ __html: sanitizeRichTextHtml(element.content || '') }}
          />
        )}
        {element.type === 'text' && isEditing && (
          <EditorContent editor={editor} style={editorContentStyle} />
        )}
        {element.type === 'image' &&
          (() => {
            const image = normalizeImageAccessibility(element)
            if (element.pptxPicture) {
              let pictureMarkup
              try {
                pictureMarkup = pictureRenderer.pictureSvg(image)
              } catch (error) {
                return (
                  <div
                    role="alert"
                    data-render-error={error?.code || 'picture-render-error'}
                    style={{
                      width: '100%',
                      height: '100%',
                      overflow: 'hidden',
                      fontSize: 12,
                      lineHeight: 1.3,
                    }}
                  >
                    {error?.message || 'Unable to render picture'}
                  </div>
                )
              }
              return (
                <>
                  <div
                    style={{ width: '100%', height: '100%', overflow: 'visible' }}
                    dangerouslySetInnerHTML={{ __html: pictureMarkup }}
                  />
                  <ImageCitation element={image} />
                </>
              )
            }
            const descriptionId = image.longDescription
              ? `image-description-${image.id}`
              : undefined
            const imgFilter =
              [
                element.filterBrightness != null && element.filterBrightness !== 100
                  ? `brightness(${element.filterBrightness}%)`
                  : '',
                element.filterContrast != null && element.filterContrast !== 100
                  ? `contrast(${element.filterContrast}%)`
                  : '',
                element.filterGrayscale ? `grayscale(${element.filterGrayscale}%)` : '',
                element.filterSaturate != null && element.filterSaturate !== 100
                  ? `saturate(${element.filterSaturate}%)`
                  : '',
                element.filterSepia ? `sepia(${element.filterSepia}%)` : '',
                element.filterBlur ? `blur(${element.filterBlur}px)` : '',
              ]
                .filter(Boolean)
                .join(' ') || undefined
            return (
              <>
                <div style={imageWrapperStyle}>
                  <img
                    src={sanitizeMediaSrc(image.src)}
                    alt={image.decorative ? '' : image.alt}
                    aria-describedby={descriptionId}
                    style={
                      element.imageW != null
                        ? {
                            position: 'absolute',
                            left: element.imageOffsetX ?? 0,
                            top: element.imageOffsetY ?? 0,
                            width: element.imageW,
                            height: element.imageH,
                            objectFit: element.objectFit || 'contain',
                            pointerEvents: 'none',
                            filter: imgFilter,
                            transform: imageFlipTransform,
                          }
                        : {
                            width: '100%',
                            height: '100%',
                            objectFit: element.objectFit || 'contain',
                            display: 'block',
                            pointerEvents: 'none',
                            filter: imgFilter,
                            transform: imageFlipTransform,
                          }
                    }
                    draggable={false}
                  />
                  {descriptionId && (
                    <span
                      id={descriptionId}
                      className="ns-image-long-description"
                      style={{
                        position: 'absolute',
                        width: 1,
                        height: 1,
                        padding: 0,
                        border: 0,
                        overflow: 'hidden',
                        clip: 'rect(0,0,0,0)',
                        clipPath: 'inset(50%)',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {image.longDescription}
                    </span>
                  )}
                  {isCropping && cropState && (
                    <CropOverlay
                      crop={cropState}
                      elW={element.width}
                      elH={element.height}
                      onHandleDown={onCropHandleDown}
                      onCommit={onCommitCrop}
                    />
                  )}
                </div>
                <ImageCitation element={image} />
              </>
            )
          })()}
        {element.type !== 'text' &&
          element.type !== 'image' &&
          (() => {
            const Renderer = getElementRenderer(element.type)
            if (isPluginElementType(element.type)) {
              const sandbox = element.pluginRuntime?.sandbox
              const sandboxUrl =
                sandbox && element.pluginSlug
                  ? `/api/plugins/${element.pluginSlug}/assets/${sandbox}`
                  : ''
              if (!sandboxUrl) {
                return (
                  <div className="flex h-full w-full items-center justify-center text-xs text-text-muted">
                    Plugin unavailable
                  </div>
                )
              }
              return (
                <PluginSandbox
                  sandboxUrl={sandboxUrl}
                  pluginData={element.pluginData || {}}
                  width={element.width}
                  height={element.height}
                  interactive={isSelected && !isDragging && !slideLocked}
                  onDataUpdate={(patch) =>
                    onUpdateElement?.(element.id, {
                      pluginData: { ...(element.pluginData || {}), ...patch },
                    })
                  }
                />
              )
            }
            if (element.type === 'html') {
              const baseUrl = window.location.href
              const isMermaid = element.embedKind === 'mermaid'
              const dependencies = isMermaid
                ? {
                    network: true,
                    offlineCapable: true,
                    resources: [
                      {
                        url: new URL('/vendor/mermaid/mermaid.min.js', baseUrl).href,
                        kind: 'script',
                      },
                    ],
                    dynamicResources: [],
                  }
                : element.htmlDependencies
              const content = isMermaid
                ? buildMermaidEmbedContent(element.mermaidSource || element.content || '')
                : element.content || ''
              const srcDoc = buildSandboxFrameDocument(content, dependencies, { baseUrl })
              return (
                <iframe
                  srcDoc={srcDoc}
                  style={htmlFrameStyle}
                  sandbox="allow-scripts"
                  title={
                    element.embedKind === 'neural-net'
                      ? 'Neural network diagram'
                      : element.embedKind === 'mermaid'
                        ? 'Mermaid diagram preview'
                        : 'HTML embed'
                  }
                />
              )
            }
            if (element.type === 'code')
              return (
                <pre className="hljs" style={codeBlockStyle}>
                  <code>{renderHighlightedCodeLines(element)}</code>
                </pre>
              )
            if (element.type === 'video') {
              const media = normalizeMediaAccessibility(element)
              const videoSrc = sanitizeMediaSrc(resolveVideoSrc(media))
              return (
                <>
                  <video
                    ref={mediaRef}
                    src={videoSrc}
                    controls={media.controls !== false}
                    autoPlay={media.autoplay || false}
                    muted={media.muted || false}
                    loop={media.loop || false}
                    poster={sanitizeMediaSrc(media.poster) || undefined}
                    style={videoStyle}
                  >
                    {media.tracks.map((track, index) => (
                      <track
                        key={`${track.src}-${index}`}
                        src={track.src}
                        kind={track.kind}
                        srcLang={track.srcLang || undefined}
                        label={track.label || undefined}
                        default={track.default}
                      />
                    ))}
                  </video>
                  {media.audioDescription && (
                    <p className="ns-media-audio-description" style={MEDIA_CAPTION_STYLE}>
                      {media.audioDescription}
                    </p>
                  )}
                  {media.transcript && (
                    <details className="ns-media-transcript" style={MEDIA_CAPTION_STYLE}>
                      <summary style={MEDIA_CAPTION_TEXT_STYLE}>Transcript</summary>
                      <p style={MEDIA_CAPTION_TEXT_STYLE}>{media.transcript}</p>
                    </details>
                  )}
                </>
              )
            }
            if (element.type === 'audio') {
              const media = normalizeMediaAccessibility(element)
              return (
                <>
                  <div style={audioWrapperStyle}>
                    <audio
                      ref={mediaRef}
                      src={sanitizeMediaSrc(media.src)}
                      controls={media.controls !== false}
                      autoPlay={media.autoplay || false}
                      loop={media.loop || false}
                      muted={media.muted || false}
                      style={audioControlStyle}
                    >
                      {media.tracks.map((track, index) => (
                        <track
                          key={`${track.src}-${index}`}
                          src={track.src}
                          kind={track.kind}
                          srcLang={track.srcLang || undefined}
                          label={track.label || undefined}
                          default={track.default}
                        />
                      ))}
                    </audio>
                  </div>
                  {media.audioDescription && (
                    <p className="ns-media-audio-description" style={MEDIA_CAPTION_STYLE}>
                      {media.audioDescription}
                    </p>
                  )}
                  {media.transcript && (
                    <details className="ns-media-transcript" style={MEDIA_CAPTION_STYLE}>
                      <summary style={MEDIA_CAPTION_TEXT_STYLE}>Transcript</summary>
                      <p style={MEDIA_CAPTION_TEXT_STYLE}>{media.transcript}</p>
                    </details>
                  )}
                </>
              )
            }
            if (Renderer) {
              if (element.type === 'shape')
                return (
                  <Renderer
                    element={element}
                    isSelected={isSelected}
                    onUpdateElement={onUpdateElement}
                    geometryPointEditing={pointEditing}
                    fontRuntime={fontRuntime}
                    outputPixelScale={outputPixelScale}
                  />
                )
              if (element.type === 'table')
                return (
                  <Renderer
                    element={element}
                    isEditing={isEditing}
                    onUpdateElement={onUpdateElement}
                  />
                )
              if (element.type === 'chart')
                return (
                  <Renderer
                    element={element}
                    isSelected={isSelected}
                    isDragging={isDragging}
                    slideBackground={slideBackground}
                  />
                )
              if (element.type === 'latex')
                return (
                  <Renderer element={element} isSelected={isSelected} isDragging={isDragging} />
                )
              if (element.type === 'icon')
                return <Renderer element={element} iconPaths={iconPaths} />
              return <Renderer element={element} />
            }
            return null
          })()}
      </div>
      {/* These generated previews belong to the canvas gesture owner, not the iframe. */}
      {['chart', 'latex'].includes(element.type) && (
        <div
          aria-hidden="true"
          data-canvas-preview-hit-area
          style={{ position: 'absolute', inset: 0, zIndex: 1 }}
        />
      )}
      {element.fragment && <div style={fragmentBadgeStyle}>▶ {element.fragmentIndex ?? 1}</div>}
      {element.action?.hotspot && <div style={hotspotBadgeStyle}>Hotspot</div>}
      {element.groupId && isSelected && <div style={groupBadgeStyle}>Group</div>}
      {isSelected &&
        !pointEditing &&
        !isEditing &&
        !isCropping &&
        !element.locked &&
        !slideLocked &&
        Object.entries(HANDLE_STYLES).map(([handle, hStyle]) => (
          <div
            key={handle}
            data-testid={`resize-handle-${handle}`}
            style={getResizeHandleStyle(hStyle)}
            onPointerDown={(e) => {
              if (e.button !== 0) return
              e.stopPropagation()
              onPointerDown(e, 'resize', handle)
            }}
            onClick={(e) => e.stopPropagation()}
            onDoubleClick={(e) => e.stopPropagation()}
          />
        ))}
      {isSelected &&
        !pointEditing &&
        !isEditing &&
        !isCropping &&
        !element.locked &&
        !slideLocked && (
          <>
            <div style={rotationGuideStyle} />
            <div
              style={rotationHandleStyle}
              data-testid="rotation-handle"
              onPointerDown={(e) => {
                if (e.button !== 0) return
                e.stopPropagation()
                onPointerDown(e, 'rotate', null)
              }}
              onClick={(e) => e.stopPropagation()}
              onDoubleClick={(e) => e.stopPropagation()}
            />
          </>
        )}
    </div>
  )
}
