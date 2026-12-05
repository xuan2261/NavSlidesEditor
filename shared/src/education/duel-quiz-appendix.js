function defaultEscapeHtml(value) {
  return String(value ?? '').replace(
    /[&<>"']/g,
    (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]
  )
}

function collectDuelQuizAppendixSlides(slide) {
  const entries = []
  for (const el of slide?.elements || []) {
    if (!el || el.hidden) continue
    if (el.type !== 'game' || el.gameType !== 'duel-quiz') continue
    const config = el['duel-quiz']
    if (!config || config.includeAppendix !== true) continue
    const questions = Array.isArray(config.questions) ? config.questions : []
    if (!questions.length) continue

    const gameTitle = String(config.title || 'Duel Quiz')
    const theme = config.theme === 'blueprint' ? 'blueprint' : 'neutral'
    const hardIds = new Set(Array.isArray(config.hardQuestionIds) ? config.hardQuestionIds : [])

    questions.forEach((q, i) => {
      const options = Array.isArray(q?.options) ? q.options : []
      const choices = options.map((o, idx) => ({
        label: String.fromCharCode(65 + idx),
        id: o?.id ?? '',
        text: String(o?.text ?? ''),
      }))
      const correctOptionId = q?.answerKey?.optionId
      const correctChoice = choices.find((c) => c.id === correctOptionId) || {
        label: '',
        text: '',
      }
      const correctLetter = correctChoice.label
      const correctText = correctChoice.text
      const explanation = typeof q?.feedback?.explanation === 'string' ? q.feedback.explanation : ''
      const notes = `Đáp án đúng: ${correctLetter}. ${correctText}\nGiải thích: ${explanation}`

      entries.push({
        gameTitle,
        theme,
        index: i + 1,
        total: questions.length,
        isHard: hardIds.has(q?.id),
        prompt: String(q?.prompt ?? ''),
        choices,
        correctLetter,
        correctText,
        explanation,
        notes,
      })
    })
  }
  return entries
}

function renderDuelQuizAppendixPrintPage(entry, options = {}) {
  const { bgStyle = '', teacherReveal = false, escapeHtml = defaultEscapeHtml } = options
  const isBlueprint = entry.theme === 'blueprint'
  const themeBg = isBlueprint ? '#0A2540' : '#1E293B'
  const accent = isBlueprint ? '#38BDF8' : '#F59E0B'
  const cardBg = isBlueprint ? 'rgba(56,189,248,0.08)' : 'rgba(255,255,255,0.06)'
  const borderColor = isBlueprint ? 'rgba(56,189,248,0.35)' : 'rgba(245,158,11,0.35)'

  const hardBadge = entry.isHard
    ? `<span style="margin-left:10px;padding:2px 10px;border-radius:999px;background:#DC2626;color:#FFF;font-size:0.75em;font-weight:700;letter-spacing:0.04em;">HARD</span>`
    : ''

  const choicesHtml = (entry.choices || [])
    .map((choice) => {
      const isCorrect = teacherReveal && choice.label === entry.correctLetter
      const choiceBorder = isCorrect ? '2px solid #22C55E' : `1px solid ${borderColor}`
      const choiceBg = isCorrect ? 'rgba(34,197,94,0.16)' : cardBg
      return `<li style="list-style:none;padding:12px 16px;border-radius:8px;border:${choiceBorder};background:${choiceBg};color:#E2E8F0;font-size:1em;line-height:1.4;"><strong style="color:${accent};margin-right:8px;">${escapeHtml(choice.label)}.</strong>${escapeHtml(choice.text)}</li>`
    })
    .join('\n')

  const notesHtml = teacherReveal
    ? `<div data-duel-appendix-notes="true" data-static-solution="true" style="margin-top:auto;padding:14px 18px;border-radius:8px;border-left:4px solid #22C55E;background:rgba(34,197,94,0.12);color:#ECFDF5;font-size:0.9em;line-height:1.45;">
  <div><strong>Đáp án đúng:</strong> ${escapeHtml(entry.correctLetter)}. ${escapeHtml(entry.correctText)}</div>
  ${entry.explanation ? `<div style="margin-top:4px;"><strong>Giải thích:</strong> ${escapeHtml(entry.explanation)}</div>` : ''}
</div>`
    : ''

  const pageStyle = `${bgStyle || `background:${themeBg};`}font-size:calc(16px * var(--font-zoom, 1));`

  return `<div class="slide-page" data-duel-appendix-slide="true" data-duel-appendix-index="${entry.index}" data-duel-appendix-theme="${escapeHtml(entry.theme || 'neutral')}" style="${escapeHtml(pageStyle)}">
  <div style="position:absolute;inset:0;padding:36px 48px;display:flex;flex-direction:column;gap:16px;background:${themeBg};color:#F8FAFC;box-sizing:border-box;">
    <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid ${borderColor};padding-bottom:12px;">
      <span style="font-size:0.95em;font-weight:700;color:${accent};">${escapeHtml(entry.gameTitle)}</span>
      <span style="font-size:0.9em;font-weight:600;color:#CBD5E1;">Câu ${entry.index}/${entry.total}${hardBadge}</span>
    </div>
    <h3 style="font-size:1.35em;font-weight:700;line-height:1.35;color:#F8FAFC;margin:4px 0 0;">${escapeHtml(entry.prompt)}</h3>
    <ul style="display:flex;flex-direction:column;gap:10px;padding:0;margin:4px 0 0;">
${choicesHtml}
    </ul>
    ${notesHtml}
  </div>
</div>`
}

module.exports = {
  collectDuelQuizAppendixSlides,
  renderDuelQuizAppendixPrintPage,
}
