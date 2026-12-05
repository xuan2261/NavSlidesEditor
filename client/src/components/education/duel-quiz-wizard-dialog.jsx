import { useState } from 'react'
import { X } from 'lucide-react'
import { createCanonicalQuestion } from 'revealjs-shared'
import { FIELD_CLASS, newId } from '../properties/game-authoring-fields'

const SOURCE_TYPES = new Set([
  'quiz',
  'hot-potato',
  'four-corners',
  'relay-race',
  'trivia-champ',
  'duel-quiz',
])
const AVATARS = [
  ['svg:knight-a', 'Knight A'],
  ['svg:knight-b', 'Knight B'],
  ['svg:mech-a', 'Mech A'],
  ['svg:mech-b', 'Mech B'],
]
const DEFAULT_RULES = {
  hp: 1000,
  baseDamage: 100,
  secondsPerTurn: 30,
  shuffleQuestions: true,
  shuffleChoices: true,
  includeAppendix: false,
}
const DEFAULT_TEAMS = [
  { id: 'team-a', name: 'Đội A', color: '#00b4d8', avatar: 'svg:knight-a' },
  { id: 'team-b', name: 'Đội B', color: '#f97316', avatar: 'svg:knight-b' },
]

export function extractDeckSingleChoiceQuestions(slides = []) {
  if (!Array.isArray(slides)) return []
  const seenIds = new Set()
  const seenSigs = new Set()
  const results = []
  slides.forEach((slide, slideIndex) => {
    ;(Array.isArray(slide?.elements) ? slide.elements : []).forEach((el) => {
      if (el?.type !== 'game' || !SOURCE_TYPES.has(el.gameType)) return
      const list = Array.isArray(el[el.gameType]?.questions)
        ? el[el.gameType].questions
        : Array.isArray(el.questions)
          ? el.questions
          : []
      list.forEach((q) => {
        if (!q || q.kind !== 'single-choice' || !Array.isArray(q.options) || q.options.length !== 4)
          return
        const pKey = String(q.prompt || '')
          .trim()
          .toLowerCase()
        const sig = `${pKey}||${q.options
          .map((o) =>
            String(o?.text || '')
              .trim()
              .toLowerCase()
          )
          .join('|')}`
        if ((q.id && seenIds.has(q.id)) || (pKey && seenSigs.has(sig))) return
        if (q.id) seenIds.add(q.id)
        if (pKey) seenSigs.add(sig)
        results.push({
          question: structuredClone(q),
          slideIndex,
          sourceGameType: el.gameType,
          missingExplanation: !String(q.feedback?.explanation || '').trim(),
        })
      })
    })
  })
  return results
}

function makeFourChoiceQuestion(index) {
  const id = newId()
  const options = ['A', 'B', 'C', 'D'].map((l, i) => ({
    id: `${id}-opt-${i + 1}`,
    text: `Đáp án ${l}`,
  }))
  return createCanonicalQuestion({
    id,
    kind: 'single-choice',
    prompt: `Câu hỏi mới ${index}`,
    points: 100,
    timeLimit: 30,
    options,
    answerKey: { optionId: options[0].id },
    feedback: {
      correct: 'Chính xác!',
      incorrect: 'Chưa đúng!',
      explanation: 'Giải thích đáp án đúng.',
    },
  })
}

function buildInitialPool(config, slides) {
  const deck = extractDeckSingleChoiceQuestions(slides)
  const slideById = new Map(deck.map((it) => [it.question.id, it.slideIndex]))
  const current = Array.isArray(config?.questions) ? config.questions : []
  const pool = current.map((q) => ({
    question: structuredClone(q),
    slideIndex: slideById.get(q.id) ?? null,
    selected: true,
  }))
  const known = new Set(pool.map((it) => it.question.id))
  for (const it of deck) {
    if (!known.has(it.question.id) && known.add(it.question.id))
      pool.push({ question: it.question, slideIndex: it.slideIndex, selected: false })
  }
  return pool
}

export default function DuelQuizWizardDialog(props) {
  return props.isOpen ? <OpenDuelQuizWizard {...props} /> : null
}

function OpenDuelQuizWizard({ config, slides = [], onCancel, onApply }) {
  const [step, setStep] = useState(1)
  const [pool, setPool] = useState(() => buildInitialPool(config, slides))
  const [teams, setTeams] = useState(() =>
    Array.isArray(config?.teams) && config.teams.length >= 2
      ? config.teams.slice(0, 2).map((t, i) => ({ ...DEFAULT_TEAMS[i], ...t }))
      : DEFAULT_TEAMS.map((t) => ({ ...t }))
  )
  const [theme, setTheme] = useState(config?.theme === 'neutral' ? 'neutral' : 'blueprint')
  const [rules, setRules] = useState(() => ({
    ...DEFAULT_RULES,
    ...Object.fromEntries(
      Object.keys(DEFAULT_RULES)
        .filter((k) => config?.[k] !== undefined)
        .map((k) => [k, config[k]])
    ),
  }))
  const selected = pool.filter((it) => it.selected)
  const toggleItem = (id) =>
    setPool((prev) =>
      prev.map((it) =>
        it.question.id !== id || (!it.selected && selected.length >= 20)
          ? it
          : { ...it, selected: !it.selected }
      )
    )
  const addNew = () =>
    setPool((prev) => [
      ...prev,
      {
        question: makeFourChoiceQuestion(prev.length + 1),
        slideIndex: null,
        selected: selected.length < 20,
      },
    ])
  const setTeam = (idx, patch) =>
    setTeams((prev) => prev.map((t, i) => (i === idx ? { ...t, ...patch } : t)))
  const finish = (useDefaults) => {
    const questions = selected.map((it) => structuredClone(it.question))
    const ids = new Set(questions.map((q) => q.id))
    onApply({
      ...config,
      theme,
      teams,
      questions,
      hardQuestionIds: (config?.hardQuestionIds || []).filter((id) => ids.has(id)),
      reserveQuestions: (config?.reserveQuestions || []).filter((q) => !ids.has(q.id)),
      ...(useDefaults ? DEFAULT_RULES : rules),
    })
  }
  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Duel Quiz Wizard"
      onKeyDown={(e) => e.key === 'Escape' && onCancel()}
    >
      <div className="bg-card border border-border rounded-xl shadow-2xl w-full max-w-lg overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-border">
          <div>
            <h2 className="text-sm font-semibold text-text-primary">Duel Quiz Wizard</h2>
            <p className="text-[11px] text-text-muted">Bước {step}/3</p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Đóng wizard"
            className="text-text-muted p-1"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>
        <div className="p-4 space-y-3 max-h-[65vh] overflow-y-auto text-xs">
          {step === 1 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium text-text-primary">
                  Chọn câu hỏi — Đã chọn {selected.length}/20 câu
                </span>
                <button
                  type="button"
                  onClick={addNew}
                  className="rounded border border-border px-2 py-1 text-accent"
                >
                  Thêm câu hỏi mới (4 lựa chọn)
                </button>
              </div>
              {selected.length < 4 && (
                <p role="status" className="text-amber-400">
                  Cần chọn tối thiểu 4 câu hỏi (tối đa 20 câu).
                </p>
              )}
              {pool.map((it) => (
                <label
                  key={it.question.id}
                  className="flex items-start gap-2 rounded border border-border p-2"
                >
                  <input
                    type="checkbox"
                    checked={it.selected}
                    onChange={() => toggleItem(it.question.id)}
                  />
                  <span className="flex-1 text-text-primary">
                    {it.question.prompt || 'Câu hỏi chưa có nội dung'}
                    {it.slideIndex !== null && (
                      <span className="ml-1.5 rounded bg-panel px-1.5 py-0.5 text-[10px] text-text-muted">
                        Slide {it.slideIndex + 1}
                      </span>
                    )}
                    {!String(it.question.feedback?.explanation || '').trim() && (
                      <span className="ml-1.5 rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] text-amber-300">
                        Thiếu giải thích
                      </span>
                    )}
                  </span>
                </label>
              ))}
            </div>
          )}
          {step === 2 && (
            <div className="space-y-2.5">
              <p className="font-medium text-text-primary">Đội chơi & Giao diện</p>
              {teams.map((team, idx) => (
                <div
                  key={team.id}
                  className="grid grid-cols-2 gap-2 rounded border border-border p-2"
                >
                  <label className="block text-text-muted">
                    {idx === 0 ? 'Tên đội A' : 'Tên đội B'}
                    <input
                      aria-label={idx === 0 ? 'Team A name' : 'Team B name'}
                      maxLength={20}
                      value={team.name}
                      onChange={(e) => setTeam(idx, { name: e.target.value })}
                      className={FIELD_CLASS}
                    />
                  </label>
                  <label className="block text-text-muted">
                    Avatar
                    <select
                      aria-label={idx === 0 ? 'Team A avatar' : 'Team B avatar'}
                      value={team.avatar}
                      onChange={(e) => setTeam(idx, { avatar: e.target.value })}
                      className={FIELD_CLASS}
                    >
                      {AVATARS.map(([v, l]) => (
                        <option key={v} value={v}>
                          {l}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              ))}
              <label className="block text-text-muted">
                Giao diện (Theme)
                <select
                  aria-label="Giao diện (Theme)"
                  value={theme}
                  onChange={(e) => setTheme(e.target.value)}
                  className={FIELD_CLASS}
                >
                  <option value="blueprint">Blueprint</option>
                  <option value="neutral">Neutral</option>
                </select>
              </label>
            </div>
          )}
          {step === 3 && (
            <div className="space-y-2">
              <p className="font-medium text-text-primary">Luật đấu (có thể bỏ qua)</p>
              <div className="grid grid-cols-3 gap-2">
                {[
                  ['hp', 'HP (100–5000)', 100, 5000],
                  ['baseDamage', 'Sát thương (50–300)', 50, 300],
                  ['secondsPerTurn', 'Giây/lượt (5–120)', 5, 120],
                ].map(([k, l, min, max]) => (
                  <label key={k} className="block text-text-muted">
                    {l}
                    <input
                      type="number"
                      aria-label={l}
                      min={min}
                      max={max}
                      value={rules[k]}
                      onChange={(e) => setRules((r) => ({ ...r, [k]: Number(e.target.value) }))}
                      className={FIELD_CLASS}
                    />
                  </label>
                ))}
              </div>
              {[
                ['shuffleQuestions', 'Trộn thứ tự câu hỏi'],
                ['shuffleChoices', 'Trộn thứ tự đáp án'],
                ['includeAppendix', 'Xuất phụ lục PPTX/PDF'],
              ].map(([k, l]) => (
                <label key={k} className="flex items-center gap-2 text-text-primary">
                  <input
                    type="checkbox"
                    aria-label={l}
                    checked={rules[k]}
                    onChange={(e) => setRules((r) => ({ ...r, [k]: e.target.checked }))}
                  />
                  {l}
                </label>
              ))}
            </div>
          )}
        </div>
        <div className="flex items-center justify-between gap-2 px-4 py-3 border-t border-border text-xs">
          <button
            type="button"
            onClick={step === 1 ? onCancel : () => setStep(step - 1)}
            className="px-3 py-1.5 rounded border border-border"
          >
            {step === 1 ? 'Hủy' : 'Quay lại'}
          </button>
          <div className="flex gap-2">
            {step < 3 ? (
              <button
                type="button"
                onClick={() => setStep(step + 1)}
                className="px-3 py-1.5 rounded bg-accent text-white"
              >
                Tiếp theo
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => finish(true)}
                  className="px-3 py-1.5 rounded border border-border"
                >
                  Bỏ qua & Áp dụng mặc định
                </button>
                <button
                  type="button"
                  onClick={() => finish(false)}
                  className="px-3 py-1.5 rounded bg-accent text-white"
                >
                  Hoàn tất
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
