import { useState, useEffect, useLayoutEffect, useMemo, useRef, useCallback } from 'react'
import 'katex/dist/katex.min.css'
import { useEditorStore } from '../stores/editor-store'
import { useSlideOperations } from '../hooks/use-slide-operations'
import { useEditorWorkspaceWidth } from '../hooks/use-editor-workspace-width'
import { createExitEditOnEscape } from '../hooks/tiptap-exit-edit-on-escape'
import { useClipboard, createDuplicateOperation } from '../hooks/use-clipboard'
import { usePresentationState } from '../hooks/use-presentation-state'
import { useElementCreation } from '../hooks/use-element-creation'
import { useBlockLibrary } from '../hooks/use-block-library'
import { api } from '../utils/api'
import { presentInWindow } from '../utils/generateHTML'
import { useExportActions } from '../hooks/use-export-actions'
import { usePptxFidelity } from '../hooks/use-pptx-fidelity'
import { useAiActions } from '../hooks/use-ai-actions'
import { resolveLegacyEditorShortcut } from '../utils/legacy-editor-keydown-resolver'
import { showNotice } from '../utils/app-feedback'
import { getSelectionIdsForActiveSlideElement } from '../utils/active-slide-selection'
import { getBlockedActionNotice } from '../utils/blocked-action-notice'
import { useUIStore } from '../stores/ui-store'
import { Button } from '../components/ui'
import EditorLinkPrompt from '../components/editor/editor-link-prompt'
import EditorShell from '../components/editor/editor-shell'
import EditorWorkspace from '../components/editor/editor-workspace'
import { EditorPageHeader, EditorPageOverlays } from '../components/editor/editor-page-chrome'
import { useEditorActiveSlideController } from '../hooks/editor-controller/use-editor-active-slide-controller'
import { useEditorRichTextController } from '../hooks/editor-controller/use-editor-rich-text-controller'
import { useEditorInteractionReset } from '../hooks/editor-controller/use-editor-interaction-reset'
import { useEditorCommandModel } from '../hooks/editor-controller/use-editor-command-model'
import { useEditorHistoryController } from '../hooks/editor-controller/use-editor-history-controller'
import { useEditorPersistenceController } from '../hooks/editor-controller/use-editor-persistence-controller'
import { useEditorKeyboardController } from '../hooks/editor-controller/use-editor-keyboard-controller'
import { useEditorElementController } from '../hooks/editor-controller/use-editor-element-controller'
import { useEditorSelectionController } from '../hooks/editor-controller/use-editor-selection-controller'
import { useEditorPreviewStylesController } from '../hooks/editor-controller/use-editor-preview-styles-controller'
import { useEditorGameLeaderboard } from '../hooks/use-editor-game-leaderboard'
import { useEditorLiveSessionController } from '../hooks/editor-controller/use-editor-live-session-controller'
import { getElementForActiveSlideEdit, getGameElementForActiveSlide } from './editor-page-helpers'
import { useEditorLayoutController } from '../hooks/editor-controller/use-editor-layout-controller'
import LayoutManagerModal from '../components/LayoutManagerModal'
import { getEditorCommandAvailability } from '../utils/editor-command-availability'
import { resolveHistoryAuthoringSlide } from '../utils/history-authoring-slide'
import {
  cleanLang,
  deckLanguages,
  effectiveSlideIdentity,
  localizeDeck,
  resolveEffectiveSlide,
} from 'revealjs-shared'
import { resolveActiveSlide } from '../utils/active-slide-mapper'
export { getSelectionIdsForActiveSlideElement }
export { getElementForActiveSlideEdit, getGameElementForActiveSlide } from './editor-page-helpers'
export default function EditorPage({ presentationId, isTemplate = false, onGoHome }) {
  const [presentation, setPresentation, commitPresentationTransaction] = usePresentationState(null)
  const [slidePosition, setAuthoringPosition] = useState({ index: 0, vertical: null })
  const currentSlideIndex = slidePosition.index
  const verticalEdit = slidePosition.vertical
  const setCurrentSlideIndex = useCallback(
    (next) =>
      setAuthoringPosition((position) => {
        const index = typeof next === 'function' ? next(position.index) : next
        return index === position.index ? position : { index, vertical: null }
      }),
    []
  )
  const setVerticalEdit = useCallback(
    (next) =>
      setAuthoringPosition((position) => {
        const vertical = typeof next === 'function' ? next(position.vertical) : next
        return vertical === position.vertical ? position : { ...position, vertical }
      }),
    []
  )

  const selectedElementIds = useEditorStore((s) => s.selectedElementIds)
  const clipboard = useEditorStore((s) => s.clipboard)
  const setSelectedElementIds = useEditorStore((s) => s.setSelectedElementIds)
  const editingElementId = useEditorStore((s) => s.editingElementId)
  const setEditingElementId = useEditorStore((s) => s.setEditingElementId)
  const showGrid = useEditorStore((s) => s.showGrid)
  const gridSize = useEditorStore((s) => s.gridSize)
  const setGridSize = useEditorStore((s) => s.setGridSize)
  const showTimeline = useEditorStore((s) => s.showTimeline)
  const setShowTimeline = useEditorStore((s) => s.setShowTimeline)
  const showFindReplace = useEditorStore((s) => s.showFindReplace)
  const setShowFindReplace = useEditorStore((s) => s.setShowFindReplace)
  const viewMode = useEditorStore((s) => s.viewMode)
  const setViewMode = useEditorStore((s) => s.setViewMode)
  const leftPanelOpen = useUIStore((s) => s.leftPanelOpen)
  const rightPanelOpen = useUIStore((s) => s.rightPanelOpen)
  const showDesignIdeas = useUIStore((s) => s.showDesignIdeas)
  const setShowDesignIdeas = useUIStore((s) => s.setShowDesignIdeas)
  const { workspaceRef, workspaceWidth } = useEditorWorkspaceWidth()
  const [activeWorkspaceOverlay, setActiveWorkspaceOverlay] = useState(null)
  const [inspectorFocus, setInspectorFocus] = useState(null)
  const setRightPanelOpen = useUIStore((s) => s.setRightPanelOpen)
  const setActiveTab = useUIStore((s) => s.setActiveTab)
  const setFormatContext = useUIStore((s) => s.setFormatContext)
  const setSlidePosition = useUIStore((s) => s.setSlidePosition)
  const setPresentHandler = useUIStore((s) => s.setPresentHandler)
  const activeEditLanguage = useUIStore((s) => s.activeEditLanguage)
  const setActiveEditLanguage = useUIStore((s) => s.setActiveEditLanguage)
  const setExportHtmlHandler = useUIStore((s) => s.setExportHtmlHandler)
  const zoomIn = useUIStore((s) => s.zoomIn)
  const zoomOut = useUIStore((s) => s.zoomOut)
  const fitZoom = useUIStore((s) => s.fitZoom)

  const selectedElementId = selectedElementIds[selectedElementIds.length - 1] ?? null

  const [htmlEditorState, setHtmlEditorState] = useState(null) // { elementId, content }
  const [codeEditorState, setCodeEditorState] = useState(null) // { elementId, content, language }
  const [latexEditorState, setLatexEditorState] = useState(null) // { elementId, content }
  const [galleryPreviewTemplate, setGalleryPreviewTemplate] = useState(null)
  const [linkPromptOpen, setLinkPromptOpen] = useState(false)
  // eslint-disable-next-line unused-imports/no-unused-vars
  const [shareStatus, setShareStatus] = useState({ shared: false, token: null })
  const setShowTemplateModal = useUIStore((s) => s.setShowTemplateModal)
  const setShowTemplateGallery = useUIStore((s) => s.setShowTemplateGallery)
  const setShowGithubModal = useUIStore((s) => s.setShowGithubModal)
  const setShowAnimationPreview = useUIStore((s) => s.setShowAnimationPreview)
  const setShowTransitionPreview = useUIStore((s) => s.setShowTransitionPreview)
  const setShowShareModal = useUIStore((s) => s.setShowShareModal)
  const setShowSyncModal = useUIStore((s) => s.setShowSyncModal)
  const setShowHistoryModal = useUIStore((s) => s.setShowHistoryModal)
  const setShowCssEditor = useUIStore((s) => s.setShowCssEditor)
  const setShowMediaLibrary = useUIStore((s) => s.setShowMediaLibrary)
  const setShowImageUrlPrompt = useUIStore((s) => s.setShowImageUrlPrompt)
  const setShowFileBrowser = useUIStore((s) => s.setShowFileBrowser)
  const setShowAICopywriter = useUIStore((s) => s.setShowAICopywriter)
  const setShowAIGenerator = useUIStore((s) => s.setShowAIGenerator)
  const setShowAITranslate = useUIStore((s) => s.setShowAITranslate)
  const setShowLiveModal = useUIStore((s) => s.setShowLiveModal)
  const setShowAnalytics = useUIStore((s) => s.setShowAnalytics)
  const showCommandPalette = useUIStore((s) => s.showCommandPalette)
  const setShowCommandPalette = useUIStore((s) => s.setShowCommandPalette)
  const setShowKineticTextModal = useUIStore((s) => s.setShowKineticTextModal)
  const setShowMathGridModal = useUIStore((s) => s.setShowMathGridModal)
  const setShowAnimeModal = useUIStore((s) => s.setShowAnimeModal)
  const setShowThreeModal = useUIStore((s) => s.setShowThreeModal)
  const [showGameHud, setShowGameHud] = useState(false)
  const [showGameLeaderboard, setShowGameLeaderboard] = useState(false)
  const editingElementIdRef = useRef(null)
  const selectedElementIdsRef = useRef([])

  // eslint-disable-next-line react-hooks/refs
  const exitEditOnEscape = createExitEditOnEscape({
    editingElementIdRef,
    setEditingElementId,
  })

  useEffect(() => {
    selectedElementIdsRef.current = selectedElementIds
  }, [selectedElementIds])

  useEffect(() => {
    if (presentationId) {
      api
        .getShareStatus(presentationId)
        .then(setShareStatus)
        .catch(() => {})
    }
  }, [presentationId])
  const currentSlide = presentation?.slides[currentSlideIndex]
  const {
    activeSlide,
    activeSlideRef,
    currentSlideIndexRef,
    currentVerticalIndex,
    mapActive,
    verticalEditRef,
  } = useEditorActiveSlideController({
    presentation,
    currentSlideIndex,
    verticalEdit,
    setVerticalEdit,
  })
  const {
    availableLayouts,
    updateActiveLayout,
    detachActiveLayout,
    masterEdit,
    updateMasterElement,
    deleteMasterElement,
    mapAuthoringTarget,
    openLayoutManager,
    exitMasterEdit,
    layoutManagerProps,
  } = useEditorLayoutController({ presentation, setPresentation, mapActive, setSelectedElementIds })
  const authoringSlide = useMemo(
    () =>
      masterEdit
        ? {
            id: `master:${masterEdit.id}`,
            elements: masterEdit.fixedElements,
            background: masterEdit.background,
          }
        : activeSlide,
    [masterEdit, activeSlide]
  )
  const authoringSlideRef = useRef(authoringSlide)
  useLayoutEffect(() => {
    authoringSlideRef.current = authoringSlide
  }, [authoringSlide])
  const getAuthoringSlide = useCallback(() => authoringSlideRef.current, [])
  const {
    editor,
    resetContent,
    clearContent: clearRichTextContent,
    startEditingElement,
    stopEditingElement,
  } = useEditorRichTextController({
    presentation,
    setPresentation,
    mapActive: mapAuthoringTarget,
    activeSlideRef: authoringSlideRef,
    currentSlideIndexRef,
    editingElementId,
    editingElementIdRef,
    setEditingElementId,
    setSelectedElementIds,
    setActiveTab,
    getElement: getElementForActiveSlideEdit,
    exitEditOnEscape,
  })
  const insertLink = useCallback(() => {
    if (!editingElementId || !editor) {
      return showNotice('Enter text edit mode and select a text element before inserting a link.')
    }
    setLinkPromptOpen(true)
  }, [editor, editingElementId])

  const resetEditorInteraction = useEditorInteractionReset({
    clearRichTextContent,
    editingElementIdRef,
    setActiveWorkspaceOverlay,
    setCodeEditorState,
    setCurrentSlideIndex,
    setEditingElementId,
    setHtmlEditorState,
    setLatexEditorState,
    setSelectedElementIds,
    setVerticalEdit,
  })
  const resolveHistorySlide = useCallback(
    (state) =>
      resolveHistoryAuthoringSlide(state, {
        presentationId: presentation?.id,
        masterId: masterEdit?.id,
        currentSlideIndex: currentSlideIndexRef.current,
        verticalEdit: verticalEditRef.current,
      }),
    [presentation?.id, masterEdit?.id, currentSlideIndexRef, verticalEditRef]
  )
  const {
    canRedo,
    canUndo,
    handleRedo,
    handleUndo,
    hasChanges,
    markMetadataSync,
    seedHistory,
    commitHistoryTransaction,
  } = useEditorHistoryController({
    presentation,
    authoringTarget: masterEdit ? { kind: 'master', id: masterEdit.id } : null,
    setPresentation,
    setCurrentSlideIndex,
    setVerticalEdit,
    resolveHistorySlide,
    selectedElementIdsRef,
    editingElementIdRef,
    setSelectedElementIds,
    setEditingElementId,
    resetContent,
  })
  const {
    adoptGeneration,
    beginExport,
    clearSaveConflict,
    deferSaveRecovery,
    dismissSaveRecovery,
    endExport,
    firstLoadRef,
    flushPendingSave,
    handleManualSave,
    keepLocalSaveConflict,
    recoverLocalDraft,
    lastSaveError,
    lastSavedAt,
    loading,
    restorePresentation,
    retryPendingSave,
    saveConflict,
    saveRecovery,
    saveStatus,
    saving,
    useRemoteSaveConflict,
  } = useEditorPersistenceController({
    presentation,
    setPresentation,
    presentationId,
    isTemplate,
    setGridSize,
    seedHistory,
    resetEditorInteraction,
    onMetadataSync: markMetadataSync,
  })

  // When presentation first loads, clear editor content
  useEffect(() => {
    if (editor && presentation && firstLoadRef.current) {
      clearRichTextContent()
      firstLoadRef.current = false
    }
  }, [editor, presentation, clearRichTextContent, firstLoadRef])

  useEffect(() => {
    setSelectedElementIds([])
    setEditingElementId(null)
    editingElementIdRef.current = null
    clearRichTextContent()
  }, [authoringSlide?.id, clearRichTextContent, setSelectedElementIds, setEditingElementId])

  const navigateToSlide = (index, childIndex) => {
    exitMasterEdit()
    setCurrentSlideIndex(index)
    setVerticalEdit(
      childIndex == null ? null : { parentId: presentation.slides[index].id, child: childIndex }
    )
    setSelectedElementIds([])
    setEditingElementId(null)
    editingElementIdRef.current = null
    clearRichTextContent()
  }

  const { updateCurrentSlide, updateElement, deleteElement } = useEditorElementController({
    presentation,
    setPresentation,
    mapActive,
    activeSlide,
    setSelectedElementIds,
    editingElementId,
    setEditingElementId,
    editingElementIdRef,
  })
  // ── Unified element creation (extracted to use-element-creation hook) ──
  const {
    pluginTypes,
    appendElements,
    addTextElement,
    addImageElement,
    addQrCodeElement,
    addTimelineElement,
    insertEmbedHtml,
    handleInsertFromFileBrowser,
    addDividerElement,
    addGameElement,
    addPluginElement,
    addHtmlElement,
    addMermaidElement,
    addStemSimulationElement,
    openNewNeuralNetEditor,
    openHtmlEditor,
    commitHtmlEdit,
    addCodeElement,
    openCodeEditor,
    commitCodeEdit,
    addLatexElement,
    openLatexEditor,
    commitLatexEdit,
    addMarkdownElement,
    addChartElement,
    addCalloutElement,
    addIconElement,
    addShapeElement,
    addVideoElement,
    addAudioElement,
    addTableElement,
    addDrawingElement,
    addLineElement,
    addSvgElement,
    addTechnicalSymbolElement,
  } = useElementCreation({
    mapActiveSlide: mapAuthoringTarget,
    getActiveSlide: getAuthoringSlide,
    presentation,
    setPresentation,
    setSelectedElementIds,
    updateElement: masterEdit ? updateMasterElement : updateElement,
    htmlEditorState,
    setHtmlEditorState,
    codeEditorState,
    setCodeEditorState,
    latexEditorState,
    setLatexEditorState,
  })
  const getLibraryDestinationElements = useCallback(() => {
    const target = getAuthoringSlide()
    return masterEdit
      ? target?.elements || []
      : resolveEffectiveSlide(target, presentation?.layoutMasters).slide.elements
  }, [getAuthoringSlide, masterEdit, presentation?.layoutMasters])
  const { insertPreset: onInsertEducationPreset } = useBlockLibrary({
    getActiveSlide: getAuthoringSlide,
    getDestinationElements: getLibraryDestinationElements,
    appendElements,
    commitHistoryTransaction,
  })

  const {
    updateElements,
    replaceElementZOrder,
    deleteSelectedElements,
    groupElements,
    ungroupElements,
    alignElements,
    addSlide,
    deleteSlide,
    duplicateSlide,
    deleteSlides,
    duplicateSlides,
    moveSlide,
    addChildSlide,
    duplicateChildSlide,
  } = useSlideOperations({
    presentation,
    setPresentation,
    currentSlideIndex,
    setCurrentSlideIndex,
    currentSlideIndexRef,
    selectedElementIdsRef,
    editingElementIdRef,
    mapActiveSlide: mapAuthoringTarget,
    getActiveSlide: getAuthoringSlide,
  })

  const notifyBlockedAction = useCallback((reason) => {
    showNotice(getBlockedActionNotice(reason), {
      title: 'Selection locked',
      testId: 'editor-blocked-action-notice',
    })
  }, [])

  const {
    stepSelectedZOrder,
    moveSelectedToStackEdge,
    updateSelectedElements,
    toggleElementSelection,
  } = useEditorSelectionController({
    selectedElementIdsRef,
    activeSlideRef,
    getSelectionSlide: getAuthoringSlide,
    replaceElementZOrder,
    notifyBlockedAction,
    updateElement: masterEdit ? updateMasterElement : updateElement,
    updateElements,
    setSelectedElementIds,
    editingElementIdRef,
    setEditingElementId,
    clearRichTextContent,
    presentation,
    currentSlideIndexRef,
  })
  // Standalone document keydown listener for editor responsibilities the
  // shortcut registry does not model. The registry (useKeyboard) owns
  // find/replace and the chorded commands; this listener must not double-handle
  // them. Currently only the slide-sorter toggle lives here.
  useEffect(() => {
    const onKeyDown = (e) => {
      if (editingElementId || saveConflict || saveRecovery) return
      const tag = document.activeElement?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
      if (resolveLegacyEditorShortcut(e) === 'toggle-sorter') {
        setViewMode((v) => (v === 'sorter' ? 'normal' : 'sorter'))
        e.preventDefault()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [editingElementId, saveConflict, saveRecovery, setViewMode])

  useEditorPreviewStylesController({
    codeTheme: presentation?.codeTheme,
    customCSS: presentation?.customCSS,
  })
  const selectedElement =
    (masterEdit?.fixedElements || activeSlide?.elements || []).find(
      (element) => element.id === selectedElementId
    ) || null
  const targetLanguages = useMemo(() => deckLanguages(presentation), [presentation])
  const cleanedEditLang = cleanLang(activeEditLanguage)
  const effectiveEditLanguage =
    cleanedEditLang && targetLanguages.includes(cleanedEditLang) ? cleanedEditLang : null
  const localizedPresentation = useMemo(
    () =>
      effectiveEditLanguage ? localizeDeck(presentation, effectiveEditLanguage) : presentation,
    [presentation, effectiveEditLanguage]
  )
  const previewCurrentSlide = localizedPresentation?.slides?.[currentSlideIndex]
  const previewActiveSlide = useMemo(
    () =>
      effectiveEditLanguage
        ? resolveActiveSlide(localizedPresentation?.slides, currentSlideIndex, verticalEdit)
        : activeSlide,
    [
      effectiveEditLanguage,
      localizedPresentation?.slides,
      currentSlideIndex,
      verticalEdit,
      activeSlide,
    ]
  )
  const previewAuthoringSlide = masterEdit ? authoringSlide : previewActiveSlide
  const previewSelectedElement = effectiveEditLanguage
    ? (masterEdit?.fixedElements || previewActiveSlide?.elements || []).find(
        (element) => element.id === selectedElementId
      ) || null
    : selectedElement

  // Bridge selection into the ribbon so the Format tab can show/hide and relabel
  // itself. Depend on primitives (presence + type) rather than the recomputed
  // selectedElement object so this only fires on real selection changes.
  const hasSelectedElement = !!selectedElement
  const selectedElementType = selectedElement?.type ?? null
  useEffect(() => {
    setFormatContext({ hasSelection: hasSelectedElement, elementType: selectedElementType })
  }, [hasSelectedElement, selectedElementType, setFormatContext])

  // Sync slide position into the global StatusBar (which lives outside this
  // tree). total>0 also signals "editor active" so the status cluster shows.
  useEffect(() => {
    setSlidePosition({
      current: currentVerticalIndex?.parent ?? currentSlideIndex,
      total: presentation?.slides?.length ?? 0,
      vertical: currentVerticalIndex?.child ?? null,
      masterName: masterEdit?.name ?? null,
    })
  }, [
    currentSlideIndex,
    currentVerticalIndex?.parent,
    currentVerticalIndex?.child,
    masterEdit?.name,
    presentation?.slides?.length,
    setSlidePosition,
  ])

  // Register the Present action for the StatusBar; re-register when the
  // presentation changes, and clear on unmount.
  useEffect(() => {
    setPresentHandler(() =>
      effectiveEditLanguage
        ? presentInWindow(presentation, { lang: effectiveEditLanguage })
        : presentInWindow(presentation)
    )
    return () => setPresentHandler(null)
  }, [presentation, effectiveEditLanguage, setPresentHandler])

  const startSlideshow = useCallback(() => {
    if (!presentation) return
    if (effectiveEditLanguage) presentInWindow(presentation, { lang: effectiveEditLanguage })
    else presentInWindow(presentation)
  }, [presentation, effectiveEditLanguage])
  const startSlideshowCurrent = useCallback(() => {
    if (presentation)
      presentInWindow(presentation, {
        startAt: {
          h: currentVerticalIndex?.parent ?? currentSlideIndex,
          v: currentVerticalIndex ? currentVerticalIndex.child + 1 : 0,
        },
        ...(effectiveEditLanguage ? { lang: effectiveEditLanguage } : {}),
      })
  }, [presentation, currentSlideIndex, currentVerticalIndex, effectiveEditLanguage])

  // Reset slide position when leaving the editor so the cluster hides on Home.
  useEffect(() => {
    return () => setSlidePosition({ current: 0, total: 0 })
  }, [setSlidePosition])

  useEffect(() => {
    return () => setActiveEditLanguage(null)
  }, [presentationId, setActiveEditLanguage])

  // ── Command layer (Phase 1: clipboard + keyboard unified via useKeyboard/useClipboard) ──
  const notifyInteractionWarnings = useCallback((warnings) => {
    showNotice(
      warnings.map((warning) => `${warning.sourceElementId}: ${warning.error}`).join('\n'),
      {
        title: 'Repair interaction targets',
        testId: 'interaction-reference-notice',
      }
    )
  }, [])
  const { performCopy, performPaste, performCut, performDuplicate } = useClipboard({
    mapActiveSlide: mapAuthoringTarget,
    setPresentation,
    commitPresentationTransaction,
    getActiveSlide: getAuthoringSlide,
    getDestinationElements: getLibraryDestinationElements,
    getScopeId: () => JSON.stringify([presentation?.id, getAuthoringSlide()?.id]),
    onInteractionWarnings: notifyInteractionWarnings,
    getPresentation: () => presentation,
  })

  const handleSelectAll = useCallback(() => {
    const elements = getAuthoringSlide()?.elements || []
    setSelectedElementIds(elements.map((element) => element.id))
  }, [getAuthoringSlide, setSelectedElementIds])

  // Wrappers that pass required context to useClipboard callbacks
  const handleCopy = useCallback(() => {
    try {
      performCopy(getAuthoringSlide()?.elements)
    } catch (error) {
      if (!(error instanceof TypeError)) throw error
      showNotice(error.message)
    }
  }, [getAuthoringSlide, performCopy])

  const handlePaste = useCallback(() => {
    if (getAuthoringSlide()?.locked) return
    try {
      performPaste(useEditorStore.getState().clipboard)
    } catch (error) {
      if (!(error instanceof TypeError)) throw error
      showNotice(error.message)
    }
  }, [getAuthoringSlide, performPaste])

  const handleCut = useCallback(() => {
    const authoringSlide = getAuthoringSlide()
    if (authoringSlide?.locked) return
    try {
      performCut(authoringSlide?.elements, useEditorStore.getState().selectedElementIds)
    } catch (error) {
      if (!(error instanceof TypeError)) throw error
      showNotice(error.message)
    }
  }, [getAuthoringSlide, performCut])

  const handleDuplicate = useCallback(() => {
    if (getAuthoringSlide()?.locked) return
    try {
      if (performDuplicate()) return
    } catch (error) {
      if (!(error instanceof TypeError)) throw error
      showNotice(error.message)
      return
    }
    // Use createDuplicateOperation directly — reads current selection from store,
    // matching the original SlideCanvas behavior (no clipboard required).
    // Duplicate intentionally leaves the copy/cut clipboard untouched so a prior
    // Ctrl+C survives a Ctrl+D and the next paste still pastes the copied element.
    const { selectedElementIds: liveSelectedIds } = useEditorStore.getState()
    const slideEls = getAuthoringSlide()?.elements || []
    const { toAdd, warnings } = createDuplicateOperation({
      slideElements: slideEls,
      selectedElementIds: liveSelectedIds,
      destinationElements: getLibraryDestinationElements(),
    })
    if (!toAdd.length) return
    if (warnings.length) notifyInteractionWarnings(warnings)
    setPresentation((prev) =>
      mapAuthoringTarget(prev, (slide) => ({
        ...slide,
        elements: [...(slide.elements || []), ...toAdd],
      }))
    )
    // Move selection onto the new copies (matches PowerPoint/Keynote) so the
    // next nudge/format acts on the duplicates, not the originals.
    setSelectedElementIds(toAdd.map((el) => el.id))
  }, [
    getAuthoringSlide,
    getLibraryDestinationElements,
    notifyInteractionWarnings,
    setPresentation,
    mapAuthoringTarget,
    setSelectedElementIds,
    performDuplicate,
  ])

  // Media-library inserts follow the active vertical slide or master authoring surface.
  const insertMediaElement = useCallback(
    (item) => {
      if (getAuthoringSlide()?.locked) return
      const base = {
        id: crypto.randomUUID(),
        x: 100,
        y: 100,
        zIndex: (getAuthoringSlide()?.elements || []).length + 1,
      }
      let el = null
      if (item.type === 'image') {
        el = {
          ...base,
          type: 'image',
          width: 400,
          height: 300,
          src: item.url,
          objectFit: 'contain',
        }
      } else if (item.type === 'video') {
        el = { ...base, type: 'video', width: 480, height: 270, src: item.url, controls: true }
      } else if (item.type === 'audio') {
        el = { ...base, type: 'audio', width: 300, height: 60, src: item.url }
      }
      if (!el) return
      setPresentation((prev) =>
        mapAuthoringTarget(prev, (slide) => ({
          ...slide,
          elements: [...(slide.elements || []), el],
        }))
      )
    },
    [getAuthoringSlide, setPresentation, mapAuthoringTarget]
  )

  const openInspector = useCallback(
    (section) => {
      setRightPanelOpen(true)
      setShowDesignIdeas(section === 'ideas')
      setInspectorFocus((previous) => ({ section, request: (previous?.request || 0) + 1 }))
      if (workspaceWidth < 1280) setActiveWorkspaceOverlay('inspector')
    },
    [setRightPanelOpen, setShowDesignIdeas, workspaceWidth]
  )
  const availability = getEditorCommandAvailability({
    slide: authoringSlide,
    selectedElementIds,
    clipboard,
    canUndo,
    canRedo,
    editingText: Boolean(editingElementId),
    masterEditing: Boolean(masterEdit),
    pptxSemantic: presentation?.pptxSemantic,
    presentationId: presentation?.id,
  })
  const commands = useEditorCommandModel({
    openTemplateModal: () => setShowTemplateModal(true),
    closeCommandPalette: () => setShowCommandPalette(false),
    groupElements,
    ungroupElements,
    save: handleManualSave,
    insertLink,
    zoomIn,
    zoomOut,
    fitZoom,
    startSlideshow,
    startSlideshowCurrent,
    availability,
    undo: handleUndo,
    redo: handleRedo,
    copy: handleCopy,
    cut: handleCut,
    paste: handlePaste,
    duplicate: handleDuplicate,
    deleteSelection: deleteSelectedElements,
    selectAll: handleSelectAll,
    insertText: addTextElement,
    findReplace: () => setShowFindReplace((value) => !value),
    timeline: () => setShowTimeline(true),
    speakerNotes: () => openInspector('notes'),
    selectionPane: () => openInspector('layers'),
    slideSorter: () => setViewMode((value) => (value === 'normal' ? 'sorter' : 'normal')),
  })
  const gameSourceSlide = activeSlide || presentation?.slides?.[currentSlideIndex]
  const activeGameElement = getGameElementForActiveSlide(
    activeSlide,
    presentation?.slides?.[currentSlideIndex],
    selectedElementId,
    presentation?.layoutMasters
  )
  const currentGameType = activeGameElement?.gameType || null
  const effectiveGameSlideId = gameSourceSlide
    ? effectiveSlideIdentity(
        gameSourceSlide,
        currentVerticalIndex?.parent ?? currentSlideIndex,
        currentVerticalIndex ? currentVerticalIndex.child + 1 : 0
      )
    : null
  const {
    currentLiveRoomCode,
    currentLivePresenterToken,
    currentLiveRemoteToken,
    currentLiveSpeakerToken,
    emitGameShortcutAction,
    handlePresenterWindowOpened,
    handleStartLive,
    isPresenterPopupActive,
  } = useEditorLiveSessionController({
    presentationId,
    setShowLiveModal,
    activeGameElement,
    effectiveSlideId: effectiveGameSlideId,
    currentGameType,
  })
  const gameLeaderboardScores = useEditorGameLeaderboard(activeGameElement)
  const {
    contract: pptxFidelity,
    loading: pptxFidelityLoading,
    error: fidelityError,
    reload: reloadPptxFidelity,
  } = usePptxFidelity(presentation)
  // Export/import + AI action handlers (extracted to hooks)
  const {
    onExportPDF,
    onExportPPTX,
    onExportHTML,
    staticExportTeacherReveal,
    onStaticExportTeacherRevealChange,
    onExportProject,
    onOpenProject,
    onDownloadPptxOriginal,
    onExportValidatedEditedRevision,
    onGenerateReconstructedPPTX,
    pptxExportConflict,
    clearPptxExportConflict,
  } = useExportActions(presentation, {
    beginExport,
    endExport,
    flushPendingSave,
    onAggregateGeneration: adoptGeneration,
    onValidatedExport: reloadPptxFidelity,
  })
  const { onCreatePresentation, onAICopywriterApply, onApplyTranslations } = useAiActions({
    presentation,
    setPresentation,
    updateElement: masterEdit ? updateMasterElement : updateElement,
    selectedElementId,
  })

  useEffect(() => {
    setExportHtmlHandler(onExportHTML)
    return () => setExportHtmlHandler(null)
  }, [onExportHTML, setExportHtmlHandler])

  useEditorKeyboardController({
    disabled: loading || Boolean(saveConflict) || Boolean(saveRecovery),
    handleManualSave,
    handleCopy,
    handleCut,
    handlePaste,
    handleDuplicate,
    handleUndo,
    handleRedo,
    deleteSelectedElements,
    handleSelectAll,
    setShowFindReplace,
    showCommandPalette,
    setShowCommandPalette,
    showGameHud,
    setShowGameHud,
    showGameLeaderboard,
    setShowGameLeaderboard,
    setSelectedElementIds,
    setEditingElementId,
    selectedElementIdsRef,
    activeSlideRef: authoringSlideRef,
    notifyBlockedAction,
    presentation,
    updateElements,
    setCurrentSlideIndex,
    editingElementId,
    currentGameType,
    isPresenterPopupActive,
    startSlideshow,
    startSlideshowCurrent,
    activeGameElement,
    emitGameShortcutAction,
    setShowTemplateModal,
    groupElements,
    ungroupElements,
    selectedElementIds,
    toggleElementSelection,
    stepSelectedZOrder,
    fitZoom,
    zoomIn,
    zoomOut,
  })
  if (loading) {
    return <div className="flex h-full items-center justify-center text-text-muted">Loading...</div>
  }

  if (!presentation) {
    return (
      <div className="flex h-full items-center justify-center text-text-muted">
        Presentation not found.{' '}
        <Button variant="ghost" onClick={onGoHome}>
          Go back
        </Button>
      </div>
    )
  }

  const workspaceTier =
    workspaceWidth >= 1280 ? 'wide' : workspaceWidth >= 1024 ? 'standard' : 'compact'
  const navigatorDocked = leftPanelOpen && workspaceTier !== 'compact'
  const inspectorRequested = rightPanelOpen || showDesignIdeas
  const inspectorDocked = inspectorRequested && workspaceTier === 'wide'
  const compactOverlay = workspaceTier === 'wide' ? null : activeWorkspaceOverlay

  return (
    <EditorShell>
      <EditorPageHeader
        c={{
          isTemplate,
          presentation,
          setPresentation,
          onGoHome,
          handleManualSave,
          retryPendingSave,
          saveConflict,
          saving,
          hasChanges,
          saveStatus,
          lastSaveError,
          canUndo,
          canRedo,
          handleUndo,
          handleRedo,
          startSlideshowCurrent,
          onExportPDF,
          onExportPPTX,
          onExportHTML,
          staticExportTeacherReveal,
          onStaticExportTeacherRevealChange,
          onExportProject,
          onOpenProject,
          setShowGithubModal,
          setShowSyncModal,
          setShowHistoryModal,
          setShowShareModal,
          handleStartLive,
          setShowAnalytics,
          selectedElement,
          setShowAICopywriter,
          setShowAIGenerator,
          setShowAITranslate,
          targetLanguages,
          activeEditLanguage: effectiveEditLanguage,
          setActiveEditLanguage,
          pptxFidelity,
          fidelityError,
          pptxExportConflict,
          clearPptxExportConflict,
          pptxFidelityLoading,
          reloadPptxFidelity,
          onDownloadPptxOriginal,
          onExportValidatedEditedRevision,
          onGenerateReconstructedPPTX,
        }}
      />
      <EditorWorkspace
        workspaceRef={workspaceRef}
        workspaceTier={workspaceTier}
        leftPanelOpen={leftPanelOpen}
        inspectorRequested={inspectorRequested}
        navigatorDocked={navigatorDocked}
        inspectorDocked={inspectorDocked}
        compactOverlay={compactOverlay}
        setActiveWorkspaceOverlay={setActiveWorkspaceOverlay}
        c={{
          presentation: localizedPresentation,
          setPresentation,
          fontRevision: lastSavedAt,
          currentSlide: previewCurrentSlide,
          currentSlideIndex,
          navigateToSlide,
          setCurrentSlideIndex,
          verticalEdit,
          setVerticalEdit,
          currentVerticalIndex,
          activeSlide: previewActiveSlide,
          activeSlideRef,
          editingElementId,
          authoringSlide: previewAuthoringSlide,
          availability,
          authoringSlideRef,
          setEditingElementId,
          selectedElement: previewSelectedElement,
          selectedElementId,
          selectedElementIds,
          setSelectedElementIds,
          editor,
          mapActive,
          viewMode,
          setViewMode,
          setShowFindReplace,
          isTemplate,
          showDesignIdeas,
          setShowDesignIdeas,
          setRightPanelOpen,
          inspectorFocus,
          onSpeakerNotes: () => openInspector('notes'),
          onOpenSelectionPane: () => openInspector('layers'),
          onOpenDesignIdeas: () => openInspector('ideas'),
          onToggleInspector: () => {
            if (workspaceWidth < 1280) openInspector('properties')
            else {
              setShowDesignIdeas(false)
              setRightPanelOpen(!rightPanelOpen)
            }
          },
          onToggleNavigator: () => {
            if (workspaceWidth < 1024) {
              useUIStore.getState().setLeftPanelOpen(true)
              setActiveWorkspaceOverlay((value) => (value === 'navigator' ? null : 'navigator'))
            } else useUIStore.getState().toggleLeftPanel()
          },
          setShowTemplateModal,
          setShowTemplateGallery,
          deleteSlide,
          duplicateSlide,
          deleteSlides,
          duplicateSlides,
          availableLayouts,
          updateActiveLayout,
          detachActiveLayout,
          onOpenLayoutManager: openLayoutManager,
          toggleElementSelection,
          stepSelectedZOrder,
          moveSelectedToStackEdge,
          groupElements,
          ungroupElements,
          alignElements,
          handlePaste,
          handleCut,
          handleCopy,
          handleDuplicate,
          notifyBlockedAction,
          startEditingElement,
          stopEditingElement,
          showGrid,
          gridSize,
          moveSlide,
          addChildSlide,
          duplicateChildSlide,
          updateCurrentSlide,
          updateElement: masterEdit ? updateMasterElement : updateElement,
          updateElements,
          updateSelectedElements,
          deleteElement: masterEdit ? deleteMasterElement : deleteElement,
          deleteSelectedElements,
          replaceElementZOrder,
          masterEdit,
          setShowKineticTextModal,
          setShowMathGridModal,
          setShowAnimeModal,
          setShowThreeModal,
          setShowCssEditor,
          setShowMediaLibrary,
          setShowImageUrlPrompt,
          setShowFileBrowser,
          setShowAnimationPreview,
          setShowTransitionPreview,
          pluginTypes,
          addTextElement,
          addImageElement,
          onExitMasterEdit: exitMasterEdit,
          addQrCodeElement,
          addTimelineElement,
          addDividerElement,
          addGameElement,
          addPluginElement,
          addHtmlElement,
          addMermaidElement,
          addStemSimulationElement,
          openNewNeuralNetEditor,
          onInsertEducationPreset,
          addCodeElement,
          addLatexElement,
          addMarkdownElement,
          addChartElement,
          addCalloutElement,
          addIconElement,
          addShapeElement,
          addVideoElement,
          addAudioElement,
          addTableElement,
          addDrawingElement,
          addLineElement,
          addSvgElement,
          addTechnicalSymbolElement,
          openHtmlEditor,
          openCodeEditor,
          openLatexEditor,
          pageNumber: (() => {
            if (!presentation.showPageNumbers || currentSlide?.showPageNumber === false) return null
            return presentation.slides
              .slice(0, currentSlideIndex + 1)
              .filter((slide) => slide.showPageNumber !== false).length
          })(),
        }}
      />
      <EditorPageOverlays
        c={{
          presentationId,
          presentation,
          currentSlide: authoringSlide,
          currentSlideIndex,
          verticalEdit,
          viewMode,
          setViewMode,
          setCurrentSlideIndex,
          navigateToSlide,
          setPresentation,
          restorePresentation,
          htmlEditorState,
          setHtmlEditorState,
          commitHtmlEdit,
          codeEditorState,
          setCodeEditorState,
          commitCodeEdit,
          latexEditorState,
          setLatexEditorState,
          commitLatexEdit,
          showFindReplace,
          setShowFindReplace,
          showTimeline,
          setShowTimeline,
          updateElement: masterEdit ? updateMasterElement : updateElement,
          currentGameType,
          showGameHud,
          setShowGameHud,
          showGameLeaderboard,
          setShowGameLeaderboard,
          gameLeaderboardScores,
          selectedElementId,
          commands,
          liveRoomCode: currentLiveRoomCode,
          livePresenterToken: currentLivePresenterToken,
          liveRemoteToken: currentLiveRemoteToken,
          liveSpeakerToken: currentLiveSpeakerToken,
          onPresenterWindowOpened: handlePresenterWindowOpened,
          galleryPreviewTemplate,
          setGalleryPreviewTemplate,
          addSlide,
          addImageElement,
          insertEmbedHtml,
          handleInsertFromFileBrowser,
          onCreatePresentation,
          onAICopywriterApply,
          onApplyTranslations,
          onExportHtmlLang: onExportHTML,
          onPresentLang: (lang) => presentInWindow(presentation, { lang }),
          insertMediaElement,
          saveConflict,
          clearSaveConflict,
          useRemoteSaveConflict,
          keepLocalSaveConflict,
          saveRecovery,
          recoverLocalDraft,
          deferSaveRecovery,
          dismissSaveRecovery,
        }}
      />
      {layoutManagerProps && <LayoutManagerModal {...layoutManagerProps} />}
      <EditorLinkPrompt
        open={linkPromptOpen}
        editor={editor}
        onClose={() => setLinkPromptOpen(false)}
      />
    </EditorShell>
  )
}
