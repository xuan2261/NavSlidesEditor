import { useState } from 'react'
import { deckLanguages, translationStatus } from 'revealjs-shared'
import RibbonHeaderBar from '../ribbon/ribbon-header-bar'
import QuickAccessToolbar from '../QuickAccessToolbar'
import EditorModals from '../EditorModals'
import ProductTour from '../ProductTour'
import PptxImportReportPanel from '../pptx-import-report-panel'
import { TranslationBanner } from '../editor-language-switcher'
import EditorHeader from './editor-header'
import SaveConflictDialog from './save-conflict-dialog'
import SaveRecoveryDialog from './save-recovery-dialog'
import { presentInWindow } from '../../utils/generateHTML'
import { showNotice } from '../../utils/app-feedback'

export function EditorPageHeader({ c }) {
  const [dismissedReportForId, setDismissedReportForId] = useState(null)
  const reportPresentationKey = c.presentation?.id ?? '__active__'
  const showImportReport =
    Boolean(c.presentation?._pptxImportReport || c.presentation?.pptxSourceAvailable) &&
    dismissedReportForId !== reportPresentationKey
  const targetLanguages = c.targetLanguages ?? deckLanguages(c.presentation)

  return (
    <>
      <EditorHeader
        isTemplate={c.isTemplate}
        title={c.presentation.title || ''}
        onTitleChange={(e) => c.setPresentation((prev) => ({ ...prev, title: e.target.value }))}
        onGoHome={c.onGoHome}
        quickAccessToolbar={
          <QuickAccessToolbar
            onSave={c.handleManualSave}
            onRetry={c.retryPendingSave}
            retryAvailable={!c.saveConflict}
            saving={c.saving}
            hasChanges={c.hasChanges}
            saveStatus={c.saveStatus}
            saveError={c.lastSaveError}
            canUndo={c.canUndo}
            canRedo={c.canRedo}
            onUndo={c.handleUndo}
            onRedo={c.handleRedo}
          />
        }
        ribbonHeader={
          <RibbonHeaderBar
            onSave={c.handleManualSave}
            onExportPDF={c.onExportPDF}
            onExportPPTX={c.onExportPPTX}
            onExportHTML={c.onExportHTML}
            staticExportTeacherReveal={c.staticExportTeacherReveal}
            onStaticExportTeacherRevealChange={c.onStaticExportTeacherRevealChange}
            onExportProject={c.onExportProject}
            onOpenProject={c.onOpenProject}
            onGithub={() => c.setShowGithubModal(true)}
            onSync={() => c.setShowSyncModal(true)}
            onHistory={() => c.setShowHistoryModal(true)}
            onShare={() => c.setShowShareModal(true)}
            onLive={c.handleStartLive}
            onAnalytics={() => c.setShowAnalytics(true)}
            onAICopywriter={() => {
              if (c.selectedElement?.type === 'text' && c.selectedElement.content) {
                c.setShowAICopywriter(true)
              } else showNotice('Select a text element first')
            }}
            onAIGenerator={() => c.setShowAIGenerator(true)}
            onAITranslate={() => c.setShowAITranslate(true)}
            onPresent={() =>
              c.activeEditLanguage
                ? presentInWindow(c.presentation, { lang: c.activeEditLanguage })
                : presentInWindow(c.presentation)
            }
            onPresentCurrent={c.startSlideshowCurrent}
            deckLang={c.presentation?.lang}
            languages={targetLanguages}
            activeEditLanguage={c.activeEditLanguage}
            onChangeEditLanguage={c.setActiveEditLanguage}
            onOpenTranslations={() => c.setShowAITranslate(true)}
            pptxFidelity={c.pptxFidelity}
            fidelityError={c.fidelityError}
            pptxConflict={c.pptxExportConflict}
            pptxBusy={c.pptxFidelityLoading}
            onClearPptxConflict={c.clearPptxExportConflict}
            onReloadPptxFidelity={c.reloadPptxFidelity}
            pptxActions={{
              downloadOriginal: c.onDownloadPptxOriginal,
              exportValidatedRevision: c.onExportValidatedEditedRevision,
              generateReconstructed: c.onGenerateReconstructedPPTX,
            }}
          />
        }
      />
      {showImportReport ? (
        <PptxImportReportPanel
          presentation={c.presentation}
          onDismiss={() => setDismissedReportForId(reportPresentationKey)}
          className="max-h-32 shrink-0 overflow-auto border-b border-border bg-card px-4 py-2"
        />
      ) : null}
      {c.activeEditLanguage ? (
        <TranslationBanner
          activeLang={c.activeEditLanguage}
          status={translationStatus(c.presentation, c.activeEditLanguage)}
          onOpenManager={() => c.setShowAITranslate(true)}
          onExit={() => c.setActiveEditLanguage?.(null)}
        />
      ) : null}
    </>
  )
}

export function EditorPageOverlays({ c }) {
  return (
    <>
      <EditorModals
        presentationId={c.presentationId}
        presentation={c.presentation}
        currentSlide={c.currentSlide}
        currentSlideIndex={c.currentSlideIndex}
        verticalEdit={c.verticalEdit}
        viewMode={c.viewMode}
        setViewMode={c.setViewMode}
        setCurrentSlideIndex={c.setCurrentSlideIndex}
        navigateToSlide={c.navigateToSlide}
        setPresentation={c.setPresentation}
        restorePresentation={c.restorePresentation}
        htmlEditorState={c.htmlEditorState}
        setHtmlEditorState={c.setHtmlEditorState}
        commitHtmlEdit={c.commitHtmlEdit}
        codeEditorState={c.codeEditorState}
        setCodeEditorState={c.setCodeEditorState}
        commitCodeEdit={c.commitCodeEdit}
        latexEditorState={c.latexEditorState}
        setLatexEditorState={c.setLatexEditorState}
        commitLatexEdit={c.commitLatexEdit}
        showFindReplace={c.showFindReplace}
        setShowFindReplace={c.setShowFindReplace}
        showTimeline={c.showTimeline}
        setShowTimeline={c.setShowTimeline}
        updateElement={c.updateElement}
        currentGameType={c.currentGameType}
        showGameHud={c.showGameHud}
        setShowGameHud={c.setShowGameHud}
        showGameLeaderboard={c.showGameLeaderboard}
        setShowGameLeaderboard={c.setShowGameLeaderboard}
        gameLeaderboardScores={c.gameLeaderboardScores}
        selectedElementId={c.selectedElementId}
        commands={c.commands}
        liveRoomCode={c.liveRoomCode}
        livePresenterToken={c.livePresenterToken}
        liveRemoteToken={c.liveRemoteToken}
        liveSpeakerToken={c.liveSpeakerToken}
        galleryPreviewTemplate={c.galleryPreviewTemplate}
        setGalleryPreviewTemplate={c.setGalleryPreviewTemplate}
        addSlide={c.addSlide}
        addImageElement={c.addImageElement}
        insertEmbedHtml={c.insertEmbedHtml}
        handleInsertFromFileBrowser={c.handleInsertFromFileBrowser}
        onCreatePresentation={c.onCreatePresentation}
        onAICopywriterApply={c.onAICopywriterApply}
        onApplyTranslations={c.onApplyTranslations}
        onExportHtmlLang={c.onExportHtmlLang}
        onPresentLang={c.onPresentLang}
        onInsertMedia={c.insertMediaElement}
      />
      <SaveConflictDialog
        conflict={c.saveConflict}
        onClose={c.clearSaveConflict}
        onUseRemote={c.useRemoteSaveConflict}
        onKeepLocal={c.keepLocalSaveConflict}
      />
      <SaveRecoveryDialog
        draft={c.saveRecovery}
        onUseLocal={c.recoverLocalDraft}
        onUseRemote={c.dismissSaveRecovery}
        onDefer={c.deferSaveRecovery}
      />
      <ProductTour />
    </>
  )
}
