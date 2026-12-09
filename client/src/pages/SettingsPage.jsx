import { useState, useEffect, useCallback, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { SUPPORTED_REVEAL_THEMES } from 'revealjs-shared/src/theme-presets.js'
import {
  ChevronLeft,
  Save,
  Palette,
  Settings2,
  Zap,
  CheckCircle,
  XCircle,
  Loader2,
  Keyboard,
  RotateCcw,
  AlertTriangle,
  CloudUpload,
  Languages,
} from 'lucide-react'
import { testAIConnection } from '../utils/ai'
import { Button } from '../components/ui'
import { getShortcuts } from '../utils/default-keyboard-shortcut-definitions-registry'
import {
  loadOverrides,
  saveOverride,
  resetOverride,
  resetAll,
  detectConflict,
} from '../utils/shortcut-local-storage-persistence'
import { normalizeKey, isReservedChord } from '../utils/shortcut-normalizer'
import SyncModal from '../components/SyncModal'
import useSettingsDraft from './use-settings-draft'
import { DEFAULT_SETTINGS } from './settings-draft'
import SettingsConflict from './SettingsConflict'
import { useUiTranslation } from '../i18n/ui-locale'

const TRANSITIONS = ['none', 'fade', 'slide', 'convex', 'concave', 'zoom']

const PROVIDERS = [
  { value: 'openai', label: 'OpenAI', models: ['gpt-4o-mini', 'gpt-4o', 'gpt-4-turbo'] },
  {
    value: 'gemini',
    label: 'Google Gemini',
    models: ['gemini-2.0-flash', 'gemini-2.0-pro', 'gemini-1.5-flash'],
  },
  { value: 'custom', label: 'Custom (OpenAI-compatible)', models: [] },
]

const fieldClass =
  'w-full px-3 py-2 rounded-md border border-border bg-secondary text-text-primary text-sm focus:outline-none focus:border-accent'

export default function SettingsPage() {
  const navigate = useNavigate()
  const { locale, setLocale, t } = useUiTranslation()
  const draftState = useSettingsDraft()
  const {
    settings,
    setSettings,
    loading,
    saving,
    saveMsg,
    loadError,
    handleSave,
    dirty,
    conflict,
  } = draftState
  const [testStatus, setTestStatus] = useState(null) // null | 'testing' | 'ok' | 'fail'
  const [testError, setTestError] = useState('')
  const [overrides, setOverrides] = useState(() => loadOverrides())
  const [shortcuts, setShortcuts] = useState(() => getShortcuts(overrides))
  const [recordingId, setRecordingId] = useState(null) // which shortcut id is being recorded
  const [conflictId, setConflictId] = useState(null) // shortcut id that has a conflict
  const [conflictWith, setConflictWith] = useState(null) // what it's conflicting with
  const [reservedWarning, setReservedWarning] = useState(null) // reserved chord warning
  const [showSyncModal, setShowSyncModal] = useState(false)
  const recordCancelRef = useRef(null)
  const saveButtonRef = useRef(null)

  // Refresh shortcut registry after override updates
  const refreshShortcuts = useCallback(() => {
    const loaded = loadOverrides()
    setOverrides(loaded)
    setShortcuts(getShortcuts(loaded))
  }, [])

  // Global key listener for shortcut recording
  useEffect(() => {
    if (recordingId === null) return

    const handleKeyDown = (e) => {
      e.preventDefault()
      e.stopPropagation()

      // Escape cancels recording
      if (e.key === 'Escape') {
        setRecordingId(null)
        return
      }

      const chord = normalizeKey(e)

      if (isReservedChord(chord)) {
        setReservedWarning(chord)
        return
      }

      const current = getShortcuts(overrides)
      const conflict = detectConflict(recordingId, chord, current)

      if (conflict) {
        const conflicting = current.find((s) => s.id !== recordingId && s.activeKey === chord)
        setConflictId(recordingId)
        setConflictWith(conflicting?.label || chord)
        return
      }

      // Save and exit recording mode
      saveOverride(recordingId, chord)
      setRecordingId(null)
      setReservedWarning(null)
      refreshShortcuts()
    }

    window.addEventListener('keydown', handleKeyDown, { capture: true })
    const cancelRecording = () => {
      window.removeEventListener('keydown', handleKeyDown, { capture: true })
      setRecordingId(null)
    }
    recordCancelRef.current = cancelRecording

    return () => {
      window.removeEventListener('keydown', handleKeyDown, { capture: true })
      if (recordCancelRef.current === cancelRecording) recordCancelRef.current = null
    }
  }, [recordingId, overrides, refreshShortcuts])

  const cancelShortcutRecording = () => {
    if (recordCancelRef.current) {
      recordCancelRef.current()
    } else {
      setRecordingId(null)
    }
  }

  const handleResetOne = (id) => {
    resetOverride(id)
    refreshShortcuts()
    if (recordingId === id) setRecordingId(null)
  }
  const handleResetAll = () => {
    resetAll()
    refreshShortcuts()
    setRecordingId(null)
  }
  const handleStartRecord = (id) => {
    setRecordingId(id)
    setConflictId(null)
    setConflictWith(null)
    setReservedWarning(null)
  }

  const handleTestConnection = async () => {
    setTestStatus('testing')
    setTestError('')
    try {
      await testAIConnection(settings.ai)
      setTestStatus('ok')
    } catch (err) {
      setTestStatus('fail')
      setTestError(err.message)
    }
  }

  const update = (key, val) => setSettings((s) => ({ ...(s || DEFAULT_SETTINGS), [key]: val }))
  const updateAI = (key, val) =>
    setSettings((s) => ({
      ...(s || DEFAULT_SETTINGS),
      ai: { ...(s?.ai || DEFAULT_SETTINGS.ai), [key]: val },
    }))
  const handleProviderChange = (providerValue) => {
    const provider =
      PROVIDERS.find((candidate) => candidate.value === providerValue) || PROVIDERS[0]
    setSettings((current) => {
      const ai = current?.ai || DEFAULT_SETTINGS.ai
      const model = provider.models.includes(ai.model) ? ai.model : provider.models[0] || ai.model
      return {
        ...(current || DEFAULT_SETTINGS),
        ai: { ...ai, provider: provider.value, model },
      }
    })
  }

  const currentProvider =
    PROVIDERS.find((p) => p.value === (settings?.ai?.provider || 'openai')) || PROVIDERS[0]

  if (loading) {
    return (
      <div className="h-screen flex items-center justify-center bg-panel">
        <p className="text-text-muted">{t('settings.loading')}</p>
      </div>
    )
  }

  return (
    <div className="h-full flex flex-col bg-panel">
      <div className="flex items-center justify-between px-6 h-14 border-b border-border bg-secondary shrink-0">
        <div className="flex items-center gap-3">
          <Button
            variant="secondary"
            onClick={() => {
              cancelShortcutRecording()
              navigate('/')
            }}
            className="px-2.5 py-1.5"
          >
            <ChevronLeft size={16} />
          </Button>
          <h1 className="text-xl">
            <Settings2 size={20} className="inline-block mr-2 align-middle" />
            {t('settings.title')}
          </h1>
        </div>
        <div className="flex items-center gap-2">
          {loadError && (
            <span className="text-[13px] text-danger" role="alert">
              {loadError}
            </span>
          )}
          {(saveMsg || dirty) && (
            <span
              className={`text-[13px] ${saveMsg.startsWith('Error') ? 'text-danger' : 'text-success'}`}
              role={saveMsg.startsWith('Error') ? 'alert' : 'status'}
              aria-label="Settings save status"
              aria-live={saveMsg.startsWith('Error') ? 'assertive' : 'polite'}
            >
              {saveMsg || t('settings.unsavedChanges')}
            </span>
          )}
          <Button
            ref={saveButtonRef}
            variant="primary"
            onClick={handleSave}
            disabled={saving || !!loadError || !!conflict}
          >
            <Save size={14} />
            {saving ? t('settings.saving') : t('settings.save')}
          </Button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto pt-7 px-8 pb-7 max-w-[640px] mx-auto">
        <SettingsConflict
          {...draftState}
          cancelShortcutRecording={cancelShortcutRecording}
          resolutionFocusRef={saveButtonRef}
        />
        {/* Interface Language */}
        <section className="mb-8" data-testid="settings-interface-language">
          <h2 className="flex items-center gap-2 mb-4">
            <Languages size={18} /> {t('settings.interfaceLanguageTitle')}
          </h2>
          <div className="rounded-lg border border-border bg-card p-4 flex flex-col gap-3">
            <p className="text-[13px] text-text-muted">{t('settings.interfaceLanguageHint')}</p>
            <div
              className="flex flex-wrap gap-2"
              role="group"
              aria-label={t('settings.interfaceLanguageTitle')}
            >
              <Button
                type="button"
                variant={locale === 'en' ? 'primary' : 'secondary'}
                data-testid="settings-locale-en"
                aria-pressed={locale === 'en'}
                onClick={() => setLocale('en')}
              >
                {t('settings.languageEnglish')}
              </Button>
              <Button
                type="button"
                variant={locale === 'vi' ? 'primary' : 'secondary'}
                data-testid="settings-locale-vi"
                aria-pressed={locale === 'vi'}
                onClick={() => setLocale('vi')}
              >
                {t('settings.languageVietnamese')}
              </Button>
            </div>
          </div>
        </section>

        {/* AI Configuration */}
        <section className="mb-8">
          <h2 className="flex items-center gap-2 mb-4">
            <Zap size={18} /> AI Configuration
          </h2>

          <div className="flex flex-col gap-4">
            {/* Provider */}
            <div>
              <label htmlFor="ai-provider" className="text-[13px] text-text-muted block mb-1.5">
                Provider
              </label>
              <select
                id="ai-provider"
                value={settings?.ai?.provider || 'openai'}
                onChange={(e) => handleProviderChange(e.target.value)}
                className={fieldClass}
              >
                {PROVIDERS.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>

            {/* API Key (not for custom without key) */}
            {currentProvider.value !== 'custom' && (
              <div>
                <label htmlFor="ai-api-key" className="text-[13px] text-text-muted block mb-1.5">
                  API Key
                </label>
                <input
                  id="ai-api-key"
                  type="password"
                  value={settings?.ai?.apiKey || ''}
                  onChange={(e) => updateAI('apiKey', e.target.value)}
                  placeholder={`Enter your ${currentProvider.label} API key`}
                  className={fieldClass}
                />
              </div>
            )}

            {/* Model selector for known providers */}
            {currentProvider.models.length > 0 && (
              <div>
                <label htmlFor="ai-model" className="text-[13px] text-text-muted block mb-1.5">
                  Model
                </label>
                <select
                  id="ai-model"
                  value={settings?.ai?.model || currentProvider.models[0]}
                  onChange={(e) => updateAI('model', e.target.value)}
                  className={fieldClass}
                >
                  {currentProvider.models.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Custom endpoint */}
            {currentProvider.value === 'custom' && (
              <>
                <div>
                  <label
                    htmlFor="ai-custom-endpoint"
                    className="text-[13px] text-text-muted block mb-1.5"
                  >
                    Endpoint URL
                  </label>
                  <input
                    id="ai-custom-endpoint"
                    type="text"
                    value={settings?.ai?.customEndpoint || ''}
                    onChange={(e) => updateAI('customEndpoint', e.target.value)}
                    placeholder="http://localhost:11434/v1"
                    className={fieldClass}
                  />
                  <p className="text-xs text-text-muted mt-1">
                    OpenAI-compatible endpoint (Ollama, LM Studio, vLLM, etc.)
                  </p>
                </div>
                <div>
                  <label
                    htmlFor="ai-custom-model"
                    className="text-[13px] text-text-muted block mb-1.5"
                  >
                    Model Name
                  </label>
                  <input
                    id="ai-custom-model"
                    type="text"
                    value={settings?.ai?.customModel || ''}
                    onChange={(e) => updateAI('customModel', e.target.value)}
                    placeholder="llama3.2"
                    className={fieldClass}
                  />
                </div>
              </>
            )}

            {/* Test Connection */}
            <div className="flex items-center gap-3">
              <Button
                variant="secondary"
                onClick={handleTestConnection}
                disabled={testStatus === 'testing'}
                className="flex items-center gap-1.5"
              >
                {testStatus === 'testing' ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <Zap size={14} />
                )}
                Test Connection
              </Button>
              {testStatus === 'ok' && (
                <span
                  role="status"
                  aria-label="AI connection status"
                  aria-live="polite"
                  className="text-success text-[13px] flex items-center gap-1"
                >
                  <CheckCircle size={14} /> Connected
                </span>
              )}
              {testStatus === 'fail' && (
                <span
                  role="status"
                  aria-label="AI connection status"
                  aria-live="polite"
                  className="text-danger text-[13px] flex items-center gap-1"
                >
                  <XCircle size={14} /> {testError || 'Failed'}
                </span>
              )}
            </div>
          </div>
        </section>

        {/* Keyboard Shortcuts */}
        <section className="mb-8">
          <div className="flex items-center justify-between mb-4">
            <h2 className="flex items-center gap-2">
              <Keyboard size={18} /> Keyboard Shortcuts
            </h2>
            <Button
              variant="ghost"
              size="sm"
              onClick={handleResetAll}
              className="text-[13px] flex items-center gap-1.5 text-text-muted hover:text-danger"
            >
              <RotateCcw size={13} /> Reset All
            </Button>
          </div>

          {recordingId !== null && (
            <div className="mb-4 px-4 py-3 rounded-md border border-accent bg-accent/10 text-[13px]">
              <span className="font-medium text-accent">Recording shortcut —</span> Press any key
              combination, or{' '}
              <kbd className="px-1.5 py-0.5 rounded bg-accent/20 text-accent font-mono text-xs">
                Esc
              </kbd>{' '}
              to cancel
            </div>
          )}

          {reservedWarning && (
            <div className="mb-4 px-4 py-3 rounded-md border border-amber-500 bg-amber-500/10 text-[13px] flex items-center gap-2">
              <AlertTriangle size={14} className="text-amber-500 shrink-0" />
              <span>
                <span className="font-medium text-amber-500">{reservedWarning}</span> is reserved by
                the browser and cannot be used.
              </span>
            </div>
          )}

          {conflictId && (
            <div className="mb-4 px-4 py-3 rounded-md border border-amber-500 bg-amber-500/10 text-[13px] flex items-center gap-2">
              <AlertTriangle size={14} className="text-amber-500 shrink-0" />
              <span>
                Shortcut <span className="font-mono font-medium">{conflictWith}</span> is already
                assigned to another command.
              </span>
            </div>
          )}

          {['clipboard', 'navigation', 'view'].map((category) => {
            const items = shortcuts.filter((s) => s.category === category)
            if (items.length === 0) return null
            const labels = { clipboard: 'Clipboard', navigation: 'Navigation', view: 'View' }
            return (
              <div key={category} className="mb-5">
                <h3 className="text-[12px] text-text-muted uppercase tracking-wider mb-2 font-medium">
                  {labels[category]}
                </h3>
                <div className="flex flex-col gap-1">
                  {items.map((shortcut) => {
                    const isRecording = recordingId === shortcut.id
                    const isOverridden = shortcut.activeKey !== shortcut.defaultKey
                    return (
                      <div
                        key={shortcut.id}
                        className="flex items-center justify-between py-1.5 px-3 rounded hover:bg-secondary/50 group"
                      >
                        <span className="text-[13px] text-text-primary">{shortcut.label}</span>
                        <div className="flex items-center gap-2">
                          {isRecording ? (
                            <span className="text-[12px] text-accent font-medium animate-pulse">
                              Press a key...
                            </span>
                          ) : (
                            <kbd className="text-[12px] px-2 py-0.5 rounded border border-border bg-secondary font-mono text-text-secondary">
                              {shortcut.activeKey}
                            </kbd>
                          )}
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() =>
                              isRecording ? setRecordingId(null) : handleStartRecord(shortcut.id)
                            }
                            aria-label={`${isRecording ? 'Cancel editing' : 'Edit'} ${shortcut.label}`}
                            className={`h-6 px-2 text-[11px] ${
                              isRecording
                                ? 'text-danger hover:text-danger'
                                : 'text-text-muted opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 hover:text-accent'
                            }`}
                          >
                            {isRecording ? 'Cancel' : 'Edit'}
                          </Button>
                          {isOverridden && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleResetOne(shortcut.id)}
                              className="h-6 px-1.5 text-[11px] text-text-muted opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 hover:text-danger"
                              title="Reset to default"
                              aria-label={`Reset ${shortcut.label} to default`}
                            >
                              <RotateCcw size={11} />
                            </Button>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            )
          })}
          <p className="text-[11px] text-text-muted mt-1">
            Click Edit to record a new shortcut. Conflicts are detected automatically.
          </p>
        </section>

        {/* Default Preferences */}
        <section className="mb-8">
          <h2 className="flex items-center gap-2 mb-4">
            <Palette size={18} /> Default Preferences
          </h2>
          <div className="flex flex-col gap-4">
            <div>
              <label htmlFor="default-theme" className="text-[13px] text-text-muted block mb-1.5">
                Default Theme
              </label>
              <select
                id="default-theme"
                value={settings?.defaultTheme || 'black'}
                onChange={(e) => update('defaultTheme', e.target.value)}
                className={fieldClass}
              >
                {SUPPORTED_REVEAL_THEMES.map((t) => (
                  <option key={t} value={t}>
                    {t.charAt(0).toUpperCase() + t.slice(1)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor="default-transition"
                className="text-[13px] text-text-muted block mb-1.5"
              >
                Default Transition
              </label>
              <select
                id="default-transition"
                value={settings?.defaultTransition || 'slide'}
                onChange={(e) => update('defaultTransition', e.target.value)}
                className={fieldClass}
              >
                {TRANSITIONS.map((t) => (
                  <option key={t} value={t}>
                    {t.charAt(0).toUpperCase() + t.slice(1)}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </section>

        {/* Cloud Sync */}
        <section className="mb-8">
          <h2 className="flex items-center gap-2 mb-4">
            <CloudUpload size={18} /> Cloud Sync
          </h2>
          <Button
            variant="secondary"
            data-testid="settings-open-sync"
            onClick={() => {
              cancelShortcutRecording()
              setShowSyncModal(true)
            }}
            className="flex items-center gap-1.5"
          >
            <CloudUpload size={14} />
            Open Sync
          </Button>
        </section>
      </div>

      {showSyncModal && <SyncModal onClose={() => setShowSyncModal(false)} />}
    </div>
  )
}
