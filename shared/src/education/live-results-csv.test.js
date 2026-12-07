import { describe, expect, it } from 'vitest'
import csvModule from './live-results-csv.js'
import wordCloudModule from './games/word-cloud.js'
import gameDefaultsModule from './game-defaults.js'

const { escapeCsvField, formatLiveGameResultsCsv } = csvModule
const { createWordCloudState, reduceWordCloud, wordCloudAggregate } = wordCloudModule
const { createDefaultGameConfig } = gameDefaultsModule

describe('escapeCsvField', () => {
  it('neutralizes spreadsheet formula prefixes', () => {
    expect(escapeCsvField('=SUM(A1:A2)')).toBe("'=SUM(A1:A2)")
    expect(escapeCsvField('+1+1')).toBe("'+1+1")
    expect(escapeCsvField('-cmd')).toBe("'-cmd")
    expect(escapeCsvField('@SUM(1,2)')).toBe('"\'@SUM(1,2)"')
    expect(escapeCsvField('\tcmd')).toBe("'\tcmd")
    expect(escapeCsvField('\rcmd')).toBe('"\'\rcmd"')
    expect(escapeCsvField('=HYPERLINK("https://evil.example","x")')).toBe(
      '"\'=HYPERLINK(""https://evil.example"",""x"")"'
    )
  })

  it('quotes fields with commas, quotes, or line breaks and handles empty/numeric values', () => {
    expect(escapeCsvField(null)).toBe('')
    expect(escapeCsvField(undefined)).toBe('')
    expect(escapeCsvField(0)).toBe('0')
    expect(escapeCsvField('hello, "world"\nnext')).toBe('"hello, ""world""\nnext"')
    expect(escapeCsvField('plain')).toBe('plain')
  })
})

describe('formatLiveGameResultsCsv', () => {
  it('formats poll options and Map players with UTF-8 BOM and CRLF line endings', () => {
    const csv = formatLiveGameResultsCsv({
      gameId: 'poll-1',
      gameType: 'poll',
      config: {
        options: [
          { id: 'a', label: 'Yes' },
          { id: 'b', text: 'No, =bad' },
        ],
      },
      state: {
        votes: [
          { participantId: 'p1', optionId: 'a' },
          { participantId: 'p2', optionId: 'a' },
        ],
      },
      players: new Map([
        ['p1', { playerId: 'p1', name: '=Alice', score: 15 }],
        ['p2', { id: 'p2', playerName: 'Bob', score: 0 }],
      ]),
    })

    expect(csv.startsWith('\uFEFF')).toBe(true)
    expect(csv.endsWith('\r\n')).toBe(true)
    const lines = csv.slice(1, -2).split('\r\n')
    expect(lines).toEqual([
      'game_id,game_type,entry_type,label,value,status,player',
      'poll-1,poll,poll-option,Yes,2,,',
      'poll-1,poll,poll-option,"No, =bad",0,,',
      "poll-1,poll,player-score,'=Alice,15,,p1",
      'poll-1,poll,player-score,Bob,0,,p2',
    ])
  })

  it('formats word-cloud entries including moderation status and Array players', () => {
    const csv = formatLiveGameResultsCsv({
      gameId: 'wc-1',
      gameType: 'word-cloud',
      config: {},
      state: {
        counts: [
          { text: 'energy', count: 3 },
          { text: '@spam', count: 1, status: 'pending' },
          { text: 'rejected-word', count: 2, status: 'rejected' },
        ],
      },
      players: [{ id: 'u1', name: 'Carol', score: 5 }],
    })

    const lines = csv.slice(1, -2).split('\r\n')
    expect(lines).toEqual([
      'game_id,game_type,entry_type,label,value,status,player',
      'wc-1,word-cloud,word,energy,3,approved,',
      "wc-1,word-cloud,word,'@spam,1,pending,",
      'wc-1,word-cloud,word,rejected-word,2,rejected,',
      'wc-1,word-cloud,player-score,Carol,5,,u1',
    ])
  })
})

describe('word-cloud optional moderation', () => {
  it('preserves unmoderated behavior when moderationRequired is not true', () => {
    const config = createDefaultGameConfig('word-cloud')
    let state = createWordCloudState(config)
    state = reduceWordCloud(config, state, { type: 'join', participantId: 'p1', name: 'P1' })
    state = reduceWordCloud(config, state, { type: 'start' })
    state = reduceWordCloud(config, state, {
      type: 'submit',
      participantId: 'p1',
      text: 'Focus',
      actionId: 'a1',
      roundId: state.roundId,
    })

    expect(state.counts).toEqual([{ text: 'focus', count: 1 }])
    expect(wordCloudAggregate(config, state)).toEqual({
      entries: [{ text: 'focus', count: 1 }],
      totalSubmissions: 1,
    })
  })

  it('holds pending words for host approve/reject and preserves status on repeat submissions', () => {
    const config = {
      ...createDefaultGameConfig('word-cloud'),
      moderationRequired: true,
      maxPhraseLength: 20,
    }
    let state = createWordCloudState(config)
    state = reduceWordCloud(config, state, { type: 'join', participantId: 'p1', name: 'P1' })
    state = reduceWordCloud(config, state, { type: 'join', participantId: 'p2', name: 'P2' })
    state = reduceWordCloud(config, state, { type: 'start' })

    state = reduceWordCloud(config, state, {
      type: 'submit',
      participantId: 'p1',
      text: '  Solar   Power ',
      actionId: 'a1',
      roundId: state.roundId,
    })
    state = reduceWordCloud(config, state, {
      type: 'submit',
      participantId: 'p2',
      text: 'Spam',
      actionId: 'a2',
      roundId: state.roundId,
    })

    expect(wordCloudAggregate(config, state)).toEqual({
      entries: [],
      totalSubmissions: 0,
      pendingEntries: [
        { text: 'solar power', count: 1, status: 'pending' },
        { text: 'spam', count: 1, status: 'pending' },
      ],
    })

    // Host ignores stale generation and approves normalized phrase
    expect(
      reduceWordCloud(config, state, { type: 'approve', generation: 99, text: 'solar power' })
    ).toBe(state)
    state = reduceWordCloud(config, state, { type: 'approve', text: 'SOLAR POWER' })
    state = reduceWordCloud(config, state, { type: 'reject', text: 'spam' })

    // Repeat submissions keep existing approved/rejected status
    state = reduceWordCloud(config, state, {
      type: 'submit',
      participantId: 'p2',
      text: 'solar power',
      actionId: 'a3',
      roundId: state.roundId,
    })
    state = reduceWordCloud(config, state, {
      type: 'submit',
      participantId: 'p1',
      text: 'spam',
      actionId: 'a4',
      roundId: state.roundId,
    })

    expect(wordCloudAggregate(config, state)).toEqual({
      entries: [{ text: 'solar power', count: 2, status: 'approved' }],
      totalSubmissions: 2,
    })
    expect(state.counts).toContainEqual({ text: 'spam', count: 2, status: 'rejected' })
  })
})
