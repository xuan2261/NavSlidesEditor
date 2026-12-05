import { useEffect, useRef, useState } from 'react'
import { createCanonicalQuestion } from 'revealjs-shared'
import { usePresentationStore } from '../../stores/presentation-store'
import DuelQuizWizardDialog from '../education/duel-quiz-wizard-dialog'
import {
  Action,
  FIELD_CLASS,
  NumberField,
  SelectField,
  TextField,
  ToggleField,
  newId,
} from './game-authoring-fields'

const EMPTY_SLIDES = []
const AVATARS = [
  ['svg:knight-a', 'Knight A'],
  ['svg:knight-b', 'Knight B'],
  ['svg:mech-a', 'Mech A'],
  ['svg:mech-b', 'Mech B'],
]
const DEFAULT_TEAMS = [
  { id: 'team-a', name: 'Đội A', color: '#00b4d8', avatar: 'svg:knight-a' },
  { id: 'team-b', name: 'Đội B', color: '#f97316', avatar: 'svg:knight-b' },
]

function createDuelQuestionDraft() {
  const id = newId()
  const options = ['A', 'B', 'C', 'D'].map((l, i) => ({
    id: `${id}-opt-${i + 1}`,
    text: `Đáp án ${l}`,
  }))
  return createCanonicalQuestion({
    id,
    kind: 'single-choice',
    prompt: '',
    points: 100,
    timeLimit: 30,
    options,
    answerKey: { optionId: options[0].id },
    feedback: { correct: '', incorrect: '', explanation: '' },
  })
}

export default function DuelQuizProperties({
  config,
  onChange,
  onEditQuestion,
  highlightedQuestionIndex = null,
  onHighlightClear,
}) {
  const slides = usePresentationStore((s) => s.presentation?.slides ?? EMPTY_SLIDES)
  const [wizardOpen, setWizardOpen] = useState(false)
  const itemRefs = useRef({})
  const questions = Array.isArray(config.questions) ? config.questions : []
  const reserveQuestions = Array.isArray(config.reserveQuestions) ? config.reserveQuestions : []
  const hardSet = new Set(Array.isArray(config.hardQuestionIds) ? config.hardQuestionIds : [])
  const teams =
    Array.isArray(config.teams) && config.teams.length >= 2
      ? config.teams.slice(0, 2).map((t, i) => ({ ...DEFAULT_TEAMS[i], ...t }))
      : DEFAULT_TEAMS

  useEffect(() => {
    if (highlightedQuestionIndex === null || highlightedQuestionIndex === undefined) return
    itemRefs.current[highlightedQuestionIndex]?.scrollIntoView?.({ block: 'nearest' })
  }, [highlightedQuestionIndex])

  const patchTeam = (idx, patch) =>
    onChange({ teams: teams.map((team, i) => (i === idx ? { ...team, ...patch } : team)) })
  const toggleHard = (id, checked) => {
    const next = new Set(hardSet)
    if (checked) next.add(id)
    else next.delete(id)
    onChange({ hardQuestionIds: [...next] })
  }
  const removeQuestion = (idx) => {
    const removed = questions[idx]
    onHighlightClear?.()
    onChange({
      questions: questions.filter((_, i) => i !== idx),
      hardQuestionIds: [...hardSet].filter((id) => id !== removed?.id),
    })
  }
  const editFromList = (listKey, list, idx) => {
    const current = list[idx]
    onEditQuestion(current, (saved) =>
      onChange({ [listKey]: list.map((q, i) => (i === idx ? { ...saved, id: current.id } : q)) })
    )
  }

  return (
    <div className="space-y-2.5 text-xs">
      <div className="flex items-end gap-1.5">
        <label className="flex-1 text-text-muted">
          Tiêu đề
          <input
            aria-label="Duel Quiz title"
            value={config.title ?? ''}
            onChange={(e) => onChange({ title: e.target.value })}
            className={FIELD_CLASS}
          />
        </label>
        <button
          type="button"
          aria-label="Open Duel Quiz wizard"
          onClick={() => setWizardOpen(true)}
          className="min-h-8 shrink-0 rounded-md border border-accent/50 bg-accent/10 px-2 py-1 text-accent"
        >
          Wizard 3 bước
        </button>
      </div>
      <SelectField
        label="Duel theme"
        value={config.theme || 'blueprint'}
        options={[
          ['blueprint', 'Blueprint'],
          ['neutral', 'Neutral'],
        ]}
        onChange={(theme) => onChange({ theme })}
      />
      <div className="space-y-1.5">
        <p className="font-semibold text-text-muted">Đội chơi (2 đội)</p>
        {teams.map((team, idx) => (
          <fieldset key={team.id} className="space-y-1 rounded border border-border p-2">
            <legend className="text-[11px] text-text-muted">Đội {idx + 1}</legend>
            <TextField
              label={`Team ${idx + 1} name`}
              maxLength={20}
              value={team.name}
              onChange={(name) => patchTeam(idx, { name })}
            />
            <div className="grid grid-cols-2 gap-1.5">
              <SelectField
                label={`Team ${idx + 1} avatar`}
                value={team.avatar}
                options={AVATARS}
                onChange={(avatar) => patchTeam(idx, { avatar })}
              />
              <TextField
                label={`Team ${idx + 1} color`}
                type="color"
                value={team.color}
                onChange={(color) => patchTeam(idx, { color })}
              />
            </div>
          </fieldset>
        ))}
      </div>
      <div className="space-y-1.5">
        <p className="font-semibold text-text-muted">Luật đấu</p>
        <div className="grid grid-cols-3 gap-1.5">
          <NumberField
            label="HP"
            value={config.hp ?? 1000}
            min={100}
            max={5000}
            integer
            onChange={(hp) => onChange({ hp })}
          />
          <NumberField
            label="Base damage"
            value={config.baseDamage ?? 100}
            min={50}
            max={300}
            integer
            onChange={(baseDamage) => onChange({ baseDamage })}
          />
          <NumberField
            label="Seconds per turn"
            value={config.secondsPerTurn ?? 30}
            min={5}
            max={120}
            integer
            onChange={(secondsPerTurn) => onChange({ secondsPerTurn })}
          />
        </div>
        <ToggleField
          label="Shuffle questions"
          value={config.shuffleQuestions}
          onChange={(shuffleQuestions) => onChange({ shuffleQuestions })}
        />
        <ToggleField
          label="Shuffle choices"
          value={config.shuffleChoices}
          onChange={(shuffleChoices) => onChange({ shuffleChoices })}
        />
        <ToggleField
          label={`Xuất phụ lục PPTX/PDF (${questions.length} slide câu hỏi + notes)`}
          value={config.includeAppendix}
          onChange={(includeAppendix) => onChange({ includeAppendix })}
        />
      </div>
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <p className="font-semibold text-text-muted">Câu hỏi ({questions.length}/20)</p>
          <Action
            label="Add duel question"
            disabled={questions.length >= 20}
            onClick={() =>
              onEditQuestion(createDuelQuestionDraft(), (saved) =>
                onChange({ questions: [...questions, saved] })
              )
            }
          >
            + Thêm câu
          </Action>
        </div>
        {questions.map((q, i) => {
          const highlighted = highlightedQuestionIndex === i
          const missingExp = !String(q.feedback?.explanation || '').trim()
          return (
            <div
              key={q.id}
              ref={(el) => {
                itemRefs.current[i] = el
              }}
              data-highlighted={highlighted ? 'true' : undefined}
              className={`space-y-1 rounded border p-2 ${highlighted ? 'border-amber-400 bg-amber-500/10 ring-1 ring-amber-400' : 'border-border'}`}
            >
              <div className="flex items-start justify-between gap-1">
                <p className="text-text-primary">
                  {i + 1}. {q.prompt || 'Chưa có câu hỏi'}
                </p>
                {missingExp && (
                  <span className="shrink-0 rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] text-amber-300">
                    Thiếu giải thích
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <label className="flex items-center gap-1 text-[11px] text-text-muted">
                  <input
                    type="checkbox"
                    aria-label={`Hard question ${i + 1}`}
                    checked={hardSet.has(q.id)}
                    onChange={(e) => toggleHard(q.id, e.target.checked)}
                  />
                  Câu khó
                </label>
                <Action
                  label={`Edit question ${i + 1}`}
                  onClick={() => editFromList('questions', questions, i)}
                >
                  Sửa
                </Action>
                <Action label={`Delete question ${i + 1}`} onClick={() => removeQuestion(i)}>
                  Xóa
                </Action>
              </div>
            </div>
          )
        })}
      </div>
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <p className="font-semibold text-text-muted">
            Câu dự phòng Sudden Death ({reserveQuestions.length}/5)
          </p>
          <Action
            label="Add reserve question"
            disabled={reserveQuestions.length >= 5}
            onClick={() =>
              onEditQuestion(createDuelQuestionDraft(), (saved) =>
                onChange({ reserveQuestions: [...reserveQuestions, saved] })
              )
            }
          >
            + Dự phòng
          </Action>
        </div>
        {reserveQuestions.map((q, i) => (
          <div
            key={q.id}
            className="flex items-center justify-between gap-1 rounded border border-border px-2 py-1"
          >
            <span className="truncate text-text-primary">
              R{i + 1}. {q.prompt || 'Chưa có câu hỏi'}
              {!String(q.feedback?.explanation || '').trim() && (
                <span className="ml-1 rounded bg-amber-500/20 px-1 text-[10px] text-amber-300">
                  Thiếu giải thích
                </span>
              )}
            </span>
            <div className="flex shrink-0 gap-1">
              <Action
                label={`Edit reserve question ${i + 1}`}
                onClick={() => editFromList('reserveQuestions', reserveQuestions, i)}
              >
                Sửa
              </Action>
              <Action
                label={`Delete reserve question ${i + 1}`}
                onClick={() =>
                  onChange({ reserveQuestions: reserveQuestions.filter((_, at) => at !== i) })
                }
              >
                Xóa
              </Action>
            </div>
          </div>
        ))}
      </div>
      <DuelQuizWizardDialog
        isOpen={wizardOpen}
        config={config}
        slides={slides}
        onCancel={() => setWizardOpen(false)}
        onApply={(next) => {
          onHighlightClear?.()
          onChange(next)
          setWizardOpen(false)
        }}
      />
    </div>
  )
}
