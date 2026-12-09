import { useMemo, useState } from 'react'
import {
  CANONICAL_GAME_TYPES,
  GAME_CATALOG,
  normalizeGameConfig,
  validateGameConfig,
} from 'revealjs-shared'
import { GamePropertiesQuestionEditor } from './game-properties-question-editor'
import { QuestionList } from './game-authoring-fields'
import PickerAuthoring from './game-authoring-picker'
import JeopardyAuthoring from './game-authoring-jeopardy'
import TeamRoundsAuthoring from './game-authoring-team-rounds'
import ResponsesAuthoring from './game-authoring-responses'
import GameDisplayFields from './game-display-fields'
import QuizProperties from './quiz-properties'
import LuckyWheelProperties from './lucky-wheel-properties'
import CountdownProperties from './countdown-properties'
import ScoreboardProperties from './scoreboard-properties'
import MemoryProperties from './memory-properties'
import FlashcardsProperties from './flashcards-properties'
import SortingProperties from './sorting-properties'
import WordPuzzleProperties from './word-puzzle-properties'
import DuelQuizProperties from './duel-quiz-properties'
import { useUiTranslation } from '../../i18n/ui-locale'
import { getLocalizedGameLabel } from '../../i18n/catalog-labels'

export default function GameProperties({ element, onUpdate, onDelete, variables = [] }) {
  const { t } = useUiTranslation()
  const [activeTab, setActiveTab] = useState('Content')
  const [editing, setEditing] = useState(null)
  const [highlightedQuestionIndex, setHighlightedQuestionIndex] = useState(null)
  const gameType = element.gameType || 'name-picker'
  const config = useMemo(() => normalizeGameConfig(element, gameType), [element, gameType])
  const change = (partial) => onUpdate({ [gameType]: { ...config, ...partial } })
  const editQuestion = (question, save) => setEditing({ question, save })
  const openErrorQuestion = (listKey, qIndex) => {
    const list = Array.isArray(config[listKey]) ? config[listKey] : null
    const target = list?.[qIndex]
    if (!target) return
    setActiveTab('Content')
    if (listKey === 'questions') setHighlightedQuestionIndex(qIndex)
    editQuestion(target, (saved) =>
      change({
        [listKey]: list.map((it, at) => (at === qIndex ? { ...saved, id: target.id } : it)),
      })
    )
  }
  const props = {
    config,
    onChange: change,
    onEditQuestion: editQuestion,
    gameType,
    variables,
    highlightedQuestionIndex,
    onHighlightClear: () => setHighlightedQuestionIndex(null),
  }
  const validation = validateGameConfig(gameType, config)
  const tabs = ['Content', 'Display']
  const tabLabels = {
    Content: t('properties.game.tabContent'),
    Display: t('properties.game.tabDisplay'),
  }
  return (
    <div className="mb-2.5 space-y-2.5">
      <div className="flex items-center justify-between">
        <span className="text-[11px] text-text-muted font-semibold">
          {t('properties.game.gameSettings')}
        </span>
        <button
          type="button"
          onClick={onDelete}
          aria-label={t('properties.game.deleteGameAria')}
          className="text-[10px] text-red-400"
        >
          {t('common.delete')}
        </button>
      </div>
      <label className="block text-[11px] text-text-muted">
        {t('properties.game.gameType')}
        <select
          aria-label={t('properties.game.gameTypeAria')}
          value={gameType}
          className="w-full min-h-8 rounded border border-border bg-card text-text-primary"
          onChange={(event) => {
            const next = event.target.value
            setActiveTab('Content')
            setEditing(null)
            setHighlightedQuestionIndex(null)
            onUpdate({ gameType: next, [next]: normalizeGameConfig(element, next) })
          }}
        >
          {CANONICAL_GAME_TYPES.map((type) => (
            <option key={type} value={type}>
              {getLocalizedGameLabel(type, GAME_CATALOG[type].label, t)}
            </option>
          ))}
        </select>
      </label>
      <div
        role="tablist"
        aria-label={t('properties.game.sectionsAria')}
        className="flex border-b border-border"
      >
        {tabs.map((tab) => (
          <button
            key={tab}
            type="button"
            role="tab"
            aria-selected={activeTab === tab}
            tabIndex={activeTab === tab ? 0 : -1}
            onClick={() => setActiveTab(tab)}
            onKeyDown={(event) => {
              if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return
              event.preventDefault()
              const next = tabs[(tabs.indexOf(tab) + 1) % tabs.length]
              setActiveTab(next)
              const tabEls = event.currentTarget.parentElement.querySelectorAll('[role="tab"]')
              tabEls[tabs.indexOf(next)]?.focus()
            }}
            className={`flex-1 px-2 py-1.5 text-[11px] ${activeTab === tab ? 'text-accent border-b-2 border-accent' : 'text-text-muted'}`}
          >
            {tabLabels[tab]}
          </button>
        ))}
      </div>
      <div
        role="tabpanel"
        aria-label={t('properties.game.tabPanelAria', { tab: tabLabels[activeTab] })}
      >
        {activeTab === 'Display' ? (
          <GameDisplayFields {...props} element={element} onUpdateElement={onUpdate} />
        ) : (
          <ContentFields {...props} />
        )}
      </div>
      {!validation.isValid && (
        <ul role="alert" className="text-xs text-red-400 space-y-1">
          {validation.errors.map((error, index) => {
            const text = `${error.path.join('.')}: ${error.message}`
            const listKey = error.path?.[0]
            const qIndex = Number(error.path?.[1])
            const canJump =
              (listKey === 'questions' || listKey === 'reserveQuestions') &&
              Number.isInteger(qIndex) &&
              Boolean(config[listKey]?.[qIndex])
            return (
              <li key={index}>
                {canJump ? (
                  <button
                    type="button"
                    onClick={() => openErrorQuestion(listKey, qIndex)}
                    className="text-left underline decoration-dotted hover:text-red-300"
                  >
                    {text}
                  </button>
                ) : (
                  text
                )}
              </li>
            )
          })}
        </ul>
      )}
      <GamePropertiesQuestionEditor
        isOpen={Boolean(editing)}
        question={editing?.question}
        onCancel={() => setEditing(null)}
        onSave={(question) => {
          editing.save(question)
          setEditing(null)
        }}
      />
    </div>
  )
}

function ContentFields(props) {
  const { t } = useUiTranslation()
  const { gameType, config, onChange, onEditQuestion, highlightedQuestionIndex } = props
  const hotPotatoFlags = [
    ['shuffleQuestions', t('properties.game.shuffleQuestions')],
    ['allowLate', t('properties.game.allowLate')],
    ['showLeaderboard', t('properties.game.showLeaderboard')],
  ]
  switch (gameType) {
    case 'name-picker':
      return <PickerAuthoring {...props} />
    case 'jeopardy':
      return <JeopardyAuthoring {...props} />
    case 'hot-potato':
      return (
        <div className="space-y-2">
          <QuestionList
            questions={config.questions}
            onChange={(questions) => onChange({ questions })}
            onEditQuestion={onEditQuestion}
          />
          {hotPotatoFlags.map(([key, label]) => (
            <label key={key} className="flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                aria-label={label}
                checked={config[key] === true}
                onChange={(e) => onChange({ [key]: e.target.checked })}
              />
              {label}
            </label>
          ))}
        </div>
      )
    case 'four-corners':
    case 'relay-race':
    case 'trivia-champ':
    case 'scattergories':
      return <TeamRoundsAuthoring {...props} />
    case 'poll':
    case 'word-cloud':
    case 'matching':
      return <ResponsesAuthoring {...props} />
    case 'quiz':
      return <QuizProperties {...props} />
    case 'lucky-wheel':
      return <LuckyWheelProperties {...props} />
    case 'countdown':
      return <CountdownProperties {...props} />
    case 'scoreboard':
      return <ScoreboardProperties {...props} />
    case 'memory':
      return <MemoryProperties {...props} />
    case 'flashcards':
      return <FlashcardsProperties {...props} />
    case 'sorting':
      return <SortingProperties {...props} />
    case 'crossword':
    case 'word-search':
      return <WordPuzzleProperties {...props} />
    case 'duel-quiz':
      return <DuelQuizProperties {...props} highlightedQuestionIndex={highlightedQuestionIndex} />
    default:
      throw new Error(`Unknown game subtype: ${gameType}`)
  }
}
