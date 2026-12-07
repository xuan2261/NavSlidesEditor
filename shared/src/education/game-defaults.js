const { isGameSubtype } = require('./game-registry.js')

const GAME_BASE_DEFAULTS = Object.freeze({
  type: 'game',
  gameType: 'name-picker',
  width: 640,
  height: 480,
  zIndex: 5,
  backgroundColor: '#1a1a2e',
  accentColor: '#6366f1',
  fontFamily: 'sans-serif',
  showSoundEffects: true,
})

function cloneGameConfig(value) {
  return structuredClone(value)
}
function sampleQuestion(id = 'question-1', count = 2, points = 10) {
  const options = Array.from({ length: count }, (_, i) => ({
    id: `${id}-option-${i + 1}`,
    text: i === 0 ? 'Paris' : ['Rome', 'London', 'Berlin'][i - 1],
  }))
  return {
    id,
    kind: 'single-choice',
    prompt: 'What is the capital of France?',
    points,
    timeLimit: 30,
    options,
    answerKey: { optionId: options[0].id },
    feedback: {
      correct: 'Correct!',
      incorrect: 'Try again.',
      explanation: 'Paris is the capital of France.',
    },
  }
}
function teams(scoreboard = false) {
  return ['Blue', 'Red'].map((name, i) => ({
    id: `team-${i + 1}`,
    name,
    color: ['#2196F3', '#FF5722'][i],
    ...(scoreboard ? { initialScore: 0 } : {}),
  }))
}
function pickerItems() {
  return Array.from({ length: 8 }, (_, i) => ({
    id: `item-${i + 1}`,
    label: `Học sinh ${i + 1}`,
    weight: 1,
  }))
}
const text = (value) => ({ type: 'text', text: value })
const factories = {
  'name-picker': () => ({
    pickerMode: 'wheel',
    items: pickerItems(),
    wheelSegments: 8,
    wheelColors: [
      '#FF5722',
      '#2196F3',
      '#4CAF50',
      '#FFC107',
      '#9C27B0',
      '#00BCD4',
      '#FF9800',
      '#795548',
    ],
    diceCount: 2,
    weighted: false,
    excludeAfterPick: true,
    animationDuration: 2500,
    showConfetti: true,
  }),
  'hot-potato': () => ({
    title: 'Hot Potato Quiz',
    questions: [sampleQuestion()],
    allowLate: false,
    showLeaderboard: true,
    shuffleQuestions: false,
  }),
  jeopardy: () => ({
    title: 'Jeopardy',
    teams: teams(),
    categories: [
      {
        id: 'category-1',
        title: 'Geography',
        questions: [sampleQuestion('cell-100', 2, 100), sampleQuestion('cell-200', 2, 200)],
      },
    ],
    dailyDouble: [],
    showTimer: true,
    timerDuration: 30,
    negativePoints: false,
    wagerLimit: 1000,
  }),
  'four-corners': () => ({
    title: 'Four Corners',
    questions: [sampleQuestion('question-1', 4)],
    cornerCount: 4,
    eliminateMode: 'wrong',
    showTimer: true,
    timerDuration: 30,
  }),
  'relay-race': () => ({
    title: 'Relay Race',
    teams: teams(),
    questions: [sampleQuestion()],
    questionsPerRound: 4,
    shuffleTeams: true,
    passOnWrong: true,
    timerDuration: 30,
  }),
  'trivia-champ': () => ({
    title: 'Trivia Championship',
    teams: teams(),
    questions: [sampleQuestion()],
    rounds: [
      {
        id: 'round-1',
        name: 'Round 1',
        mode: 'individual',
        questionIds: ['question-1'],
        timeLimit: 30,
      },
    ],
    buzzPoints: 10,
    lightningRound: { enabled: false, timePerQ: 10 },
    jackpotRound: { enabled: false, multiplier: 2 },
  }),
  scattergories: () => ({
    title: 'Scattergories',
    timePerRound: 60,
    letterMode: 'random',
    letter: 'A',
    categories: ['Food', 'Animal', 'Country', 'Name', 'Thing', 'Color'].map((label, i) => ({
      id: `category-${i + 1}`,
      label,
    })),
    teams: teams(),
    scoring: 'unique',
  }),
  poll: () => ({
    title: 'Live Poll',
    prompt: 'What do you think?',
    options: [
      { id: 'option-a', text: 'Option A' },
      { id: 'option-b', text: 'Option B' },
    ],
    showResults: true,
    allowVoteChange: true,
    timerDuration: 30,
  }),
  'word-cloud': () => ({
    title: 'Word Cloud',
    prompt: 'Share one word or short phrase',
    maxPhraseLength: 40,
    maxSubmissionsPerPlayer: 5,
    displayLimit: 50,
    timerDuration: 30,
    moderationRequired: false,
  }),
  matching: () => ({
    title: 'Matching',
    prompt: 'Match each item to its answer',
    pairs: [
      { promptId: 'prompt-1', prompt: 'France', targetId: 'target-1', target: 'Paris' },
      { promptId: 'prompt-2', prompt: 'Italy', targetId: 'target-2', target: 'Rome' },
    ],
    timerDuration: 60,
  }),
  quiz: () => ({
    title: 'Quiz',
    questions: [sampleQuestion()],
    attemptLimit: 1,
    shuffleQuestions: false,
    feedbackMode: 'immediate',
    showScore: true,
  }),
  'lucky-wheel': () => ({
    title: 'Lucky Wheel',
    items: [
      { id: 'prize-1', label: 'Choose the next activity', weight: 1 },
      { id: 'prize-2', label: 'Team bonus', weight: 1 },
    ],
    weighted: true,
    removeAfterPick: true,
    animationDuration: 2500,
    showConfetti: true,
  }),
  countdown: () => ({
    title: 'Countdown',
    durationSeconds: 60,
    autoStart: false,
    expiryMessage: 'Time is up!',
  }),
  scoreboard: () => ({
    title: 'Scoreboard',
    teams: teams(true),
    step: 1,
    minScore: 0,
    maxScore: 1000000,
    resetBoundVariables: false,
  }),
  memory: () => ({
    title: 'Memory',
    pairs: [
      { id: 'pair-1', first: text('France'), second: text('Paris') },
      { id: 'pair-2', first: text('Italy'), second: text('Rome') },
    ],
    shuffleOnStart: true,
    mismatchDelayMs: 1000,
    matchPoints: 10,
  }),
  flashcards: () => ({
    title: 'Flashcards',
    cards: [
      { id: 'card-1', front: text('Capital of France?'), back: text('Paris') },
      { id: 'card-2', front: text('Capital of Italy?'), back: text('Rome') },
    ],
    shuffleOnStart: false,
  }),
  sorting: () => ({
    title: 'Sorting',
    buckets: [
      { id: 'fruit', label: 'Fruit' },
      { id: 'vegetable', label: 'Vegetable' },
    ],
    items: [
      { id: 'apple', text: 'Apple' },
      { id: 'carrot', text: 'Carrot' },
    ],
    answerKey: {
      assignments: [
        { itemId: 'apple', bucketId: 'fruit' },
        { itemId: 'carrot', bucketId: 'vegetable' },
      ],
    },
    attemptLimit: 1,
    points: 10,
  }),
  crossword: () => ({
    title: 'Crossword',
    rows: 5,
    columns: 5,
    entries: [
      {
        id: 'entry-1',
        answer: 'CAT',
        clue: 'A small feline',
        row: 0,
        column: 0,
        direction: 'across',
      },
      {
        id: 'entry-2',
        answer: 'CAR',
        clue: 'A road vehicle',
        row: 0,
        column: 0,
        direction: 'down',
      },
    ],
    seed: 1,
  }),
  'word-search': () => ({
    title: 'Word Search',
    rows: 8,
    columns: 8,
    words: [
      { id: 'word-1', text: 'CAT' },
      { id: 'word-2', text: 'DOG' },
    ],
    seed: 1,
    directions: ['E', 'S', 'SE'],
    alphabet: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
  }),
  'duel-quiz': () => {
    const q = (id, prompt, texts, correctIdx, correct, incorrect, explanation) => {
      const options = texts.map((label, i) => ({ id: `${id}-opt-${i + 1}`, text: label }))
      return {
        id,
        kind: 'single-choice',
        prompt,
        points: 100,
        timeLimit: 30,
        options,
        answerKey: { optionId: options[correctIdx].id },
        feedback: { correct, incorrect, explanation },
      }
    }
    return {
      title: 'Duel Quiz — Cổng logic',
      theme: 'blueprint',
      hp: 1000,
      baseDamage: 100,
      secondsPerTurn: 30,
      shuffleQuestions: true,
      shuffleChoices: true,
      includeAppendix: false,
      teams: [
        { id: 'team-a', name: 'Đội A', color: '#00b4d8', avatar: 'svg:knight-a' },
        { id: 'team-b', name: 'Đội B', color: '#f97316', avatar: 'svg:knight-b' },
      ],
      questions: [
        q(
          'duel-q1',
          'Cổng AND với hai đầu vào A = 1 và B = 0 cho đầu ra bằng bao nhiêu?',
          ['0', '1', 'Không xác định', 'Phụ thuộc xung nhịp'],
          0,
          'Chính xác! Cổng AND chỉ ra 1 khi cả hai đầu vào đều bằng 1.',
          'Chưa đúng. Với A = 1 và B = 0, phép nhân logic 1 · 0 = 0.',
          'Cổng AND thực hiện phép hội (A · B): chỉ cho đầu ra 1 khi tất cả đầu vào bằng 1, nên 1 AND 0 = 0.'
        ),
        q(
          'duel-q2',
          'Cổng OR với hai đầu vào A = 0 và B = 1 cho đầu ra bằng bao nhiêu?',
          ['0', '1', 'A', 'B đảo'],
          1,
          'Chính xác! Cổng OR cho đầu ra 1 khi có ít nhất một đầu vào bằng 1.',
          'Chưa đúng. Vì B = 1 nên 0 OR 1 cho kết quả bằng 1.',
          'Cổng OR thực hiện phép tuyển (A + B): chỉ cần ít nhất một đầu vào bằng 1 thì đầu ra là 1, nên 0 OR 1 = 1.'
        ),
        q(
          'duel-q3',
          'Cổng XOR cho đầu ra bằng 1 khi nào?',
          [
            'Khi hai đầu vào khác nhau',
            'Khi cả hai đầu vào bằng 1',
            'Khi cả hai đầu vào bằng 0',
            'Luôn bằng 1 với mọi đầu vào',
          ],
          0,
          'Chính xác! XOR phát hiện sự khác nhau giữa hai bit đầu vào.',
          'Chưa đúng. XOR chỉ trả về 1 khi hai đầu vào có giá trị khác nhau.',
          'Cổng XOR (Exclusive OR) cho đầu ra 1 khi hai đầu vào khác nhau (0-1 hoặc 1-0) và bằng 0 khi hai đầu vào giống nhau.'
        ),
        q(
          'duel-q4',
          'Theo định luật De Morgan, biểu thức NOT (A AND B) tương đương với biểu thức nào?',
          ['(NOT A) OR (NOT B)', '(NOT A) AND (NOT B)', 'A XOR B', 'A OR B'],
          0,
          'Xuất sắc! Bạn đã áp dụng đúng định luật De Morgan cho cổng NAND.',
          'Chưa đúng. Khi đảo phép AND, dấu AND đổi thành OR và từng biến bị đảo.',
          'Định luật De Morgan khẳng định NOT (A AND B) = (NOT A) OR (NOT B), tương ứng chuyển đổi cổng NAND.'
        ),
      ],
      hardQuestionIds: ['duel-q4'],
      reserveQuestions: [
        q(
          'duel-r1',
          'Cổng NOR với hai đầu vào A = 0 và B = 0 cho đầu ra bằng bao nhiêu?',
          ['0', '1', 'Bằng A', 'Không xác định'],
          1,
          'Chính xác! 0 OR 0 = 0, đảo lại qua NOT được 1.',
          'Chưa đúng. Cổng NOR là đảo của OR: NOT (0 OR 0) = 1.',
          'Cổng NOR là tổ hợp OR nối tiếp NOT: khi A = 0 và B = 0 thì A OR B = 0, sau khi đảo cho đầu ra 1.'
        ),
      ],
    }
  },
}
function createDefaultGameConfig(type) {
  if (!isGameSubtype(type)) throw new Error(`Unknown game subtype: ${String(type)}`)
  return factories[type]()
}
module.exports = { GAME_BASE_DEFAULTS, createDefaultGameConfig, cloneGameConfig }
