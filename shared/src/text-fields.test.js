import { describe, expect, it } from 'vitest'
import textFieldsMod from './text-fields.js'

const { textFields, slideTextFields, deckTextFields, setAtPath, setTextField } = textFieldsMod

describe('textFields', () => {
  it('extracts text, shape, markdown, image, video, and audio fields (non-empty only)', () => {
    expect(textFields(null)).toEqual([])
    expect(textFields({ type: 'text', content: '' })).toEqual([])
    expect(textFields({ type: 'text', content: '   ' })).toEqual([])
    expect(textFields({ type: 'text', content: '<p>Hello</p>' })).toEqual([
      { path: ['content'], kind: 'html', value: '<p>Hello</p>' },
    ])
    expect(textFields({ type: 'shape', text: 'Box', textHtml: '<p><b>Box</b></p>' })).toEqual([
      { path: ['text'], kind: 'plain', value: 'Box' },
      { path: ['textHtml'], kind: 'html', value: '<p><b>Box</b></p>' },
    ])
    expect(textFields({ type: 'markdown', content: '# Title' })).toEqual([
      { path: ['content'], kind: 'plain', value: '# Title' },
    ])
    expect(
      textFields({
        type: 'image',
        alt: 'Chart diagram',
        longDescription: 'Detailed trend',
        citationText: 'Source 2026',
      })
    ).toEqual([
      { path: ['alt'], kind: 'plain', value: 'Chart diagram' },
      { path: ['longDescription'], kind: 'plain', value: 'Detailed trend' },
      { path: ['citationText'], kind: 'plain', value: 'Source 2026' },
    ])
    expect(textFields({ type: 'video', transcript: 'Line 1', audioDescription: '' })).toEqual([
      { path: ['transcript'], kind: 'plain', value: 'Line 1' },
    ])
    expect(textFields({ type: 'audio', transcript: '', audioDescription: 'Music cue' })).toEqual([
      { path: ['audioDescription'], kind: 'plain', value: 'Music cue' },
    ])
  })

  it('extracts chart, timeline, and game fields cleanly', () => {
    expect(
      textFields({
        type: 'chart',
        chartTitle: 'Revenue',
        axisTitles: { category: 'Quarter', value: 'USD' },
        chartData: {
          labels: ['Q1', ''],
          datasets: [{ label: '2026', data: [10, 20] }],
        },
      })
    ).toEqual([
      { path: ['chartTitle'], kind: 'plain', value: 'Revenue' },
      { path: ['axisTitles', 'category'], kind: 'plain', value: 'Quarter' },
      { path: ['axisTitles', 'value'], kind: 'plain', value: 'USD' },
      { path: ['chartData', 'labels', 0], kind: 'plain', value: 'Q1' },
      { path: ['chartData', 'datasets', 0, 'label'], kind: 'plain', value: '2026' },
    ])

    expect(
      textFields({
        type: 'timeline',
        events: [{ title: 'Start', description: 'Phase 1' }],
        items: [{ label: 'Milestone', description: 'Done' }],
      })
    ).toEqual([
      { path: ['events', 0, 'title'], kind: 'plain', value: 'Start' },
      { path: ['events', 0, 'description'], kind: 'plain', value: 'Phase 1' },
      { path: ['items', 0, 'label'], kind: 'plain', value: 'Milestone' },
      { path: ['items', 0, 'description'], kind: 'plain', value: 'Done' },
    ])

    expect(
      textFields({
        type: 'game',
        config: {
          title: 'Quick Quiz',
          prompt: 'Choose one',
          question: '2+2?',
          options: [{ label: '4' }],
          questions: [{ question: 'Capital of France?' }],
        },
      })
    ).toEqual([
      { path: ['config', 'title'], kind: 'plain', value: 'Quick Quiz' },
      { path: ['config', 'prompt'], kind: 'plain', value: 'Choose one' },
      { path: ['config', 'question'], kind: 'plain', value: '2+2?' },
      { path: ['config', 'options', 0, 'label'], kind: 'plain', value: '4' },
      { path: ['config', 'questions', 0, 'question'], kind: 'plain', value: 'Capital of France?' },
    ])

    expect(
      textFields({
        type: 'game',
        gameType: 'poll',
        poll: {
          title: 'Live Poll',
          prompt: 'Pick one',
          options: [{ id: 'a', text: 'Option A' }],
        },
      })
    ).toEqual([
      { path: ['poll', 'title'], kind: 'plain', value: 'Live Poll' },
      { path: ['poll', 'prompt'], kind: 'plain', value: 'Pick one' },
      { path: ['poll', 'options', 0, 'text'], kind: 'plain', value: 'Option A' },
    ])
  })

  it('extracts plain and rich table cell text without losing structure', () => {
    const table = {
      type: 'table',
      data: [
        ['Name', { html: '<b style="color:#ef4444">Score</b>' }],
        ['', { html: '<i>  </i>' }],
      ],
    }
    expect(textFields(table)).toEqual([
      { path: ['data', 0, 0], kind: 'plain', value: 'Name' },
      { path: ['data', 0, 1], kind: 'plain', value: 'Score' },
    ])
  })

  it('extracts neuralNetConfig.title for neural-net html embeds and ignores plain html', () => {
    expect(textFields({ type: 'html', content: '<p>Raw</p>' })).toEqual([])
    expect(
      textFields({ type: 'html', embedKind: 'neural-net', neuralNetConfig: { title: 'LeNet-5' } })
    ).toEqual([{ path: ['neuralNetConfig', 'title'], kind: 'plain', value: 'LeNet-5' }])
  })
})

describe('slideTextFields & deckTextFields', () => {
  it('extracts slide notes, speakerNotes, section and deck title/sequenceSections', () => {
    expect(slideTextFields({ notes: 'Note A', speakerNotes: 'Note B', section: 'Intro' })).toEqual([
      { path: ['notes'], kind: 'plain', value: 'Note A' },
      { path: ['speakerNotes'], kind: 'plain', value: 'Note B' },
      { path: ['section'], kind: 'plain', value: 'Intro' },
    ])
    expect(
      deckTextFields({
        title: 'Annual Review',
        sequenceSections: ['Opening', { label: 'Metrics' }, ''],
      })
    ).toEqual([
      { path: ['title'], kind: 'plain', value: 'Annual Review' },
      { path: ['sequenceSections', 0], kind: 'plain', value: 'Opening' },
      { path: ['sequenceSections', 1, 'label'], kind: 'plain', value: 'Metrics' },
    ])
  })
})

describe('setAtPath & setTextField', () => {
  it('updates nested paths immutably and preserves rich table cell formatting', () => {
    const table = {
      type: 'table',
      data: [
        ['Header', { html: '<strong style="color:red">Bold Cell</strong>' }],
        ['Row 1', 'Val 1'],
      ],
    }
    const updated = setAtPath(table, ['data', 0, 1], 'Ô đậm')
    expect(updated).not.toBe(table)
    expect(updated.data[0][1]).toEqual({ html: '<strong style="color: red">Ô đậm</strong>' })
    expect(table.data[0][1]).toEqual({ html: '<strong style="color:red">Bold Cell</strong>' })

    const chart = { type: 'chart', chartData: { labels: ['One'], datasets: [{ label: 'S1' }] } }
    const nextChart = setTextField(chart, ['chartData', 'datasets', 0, 'label'], 'Chuỗi 1')
    expect(nextChart.chartData.datasets[0].label).toBe('Chuỗi 1')
    expect(chart.chartData.datasets[0].label).toBe('S1')
  })

  it('blocks prototype pollution keys and inherited property traversal', () => {
    const base = { nested: { ok: 'yes' } }
    for (const unsafePath of [
      ['__proto__', 'polluted'],
      ['constructor', 'prototype', 'polluted'],
      ['prototype', 'polluted'],
      ['nested', '__proto__', 'polluted'],
    ]) {
      const result = setAtPath(base, unsafePath, 'pwned')
      expect(result).toBe(base)
      expect({}.polluted).toBeUndefined()
      expect(Object.prototype.polluted).toBeUndefined()
    }
    const inherited = setAtPath({}, ['toString', 'evil'], true)
    expect(typeof Object.prototype.toString).toBe('function')
    expect(Object.prototype.toString.evil).toBeUndefined()
    expect(inherited.toString).toEqual({ evil: true })
  })
})
