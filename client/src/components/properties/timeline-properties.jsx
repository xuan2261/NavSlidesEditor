import { useId, useState } from 'react'
import { Button, Input, Select, ColorPicker } from '../../components/ui'
import { clampNumber } from '../../utils/number-input'
import { getSafeMidpointDate } from './timeline-date-utils'
import FocusedAuthoringTextInput from './focused-authoring-text-input'
import { useUiTranslation } from '../../i18n/ui-locale'

export default function TimelineProperties({ element, onUpdate }) {
  const { t } = useUiTranslation()
  const [rangeError, setRangeError] = useState(null)
  const rangeErrorId = useId()
  const spacing = element.tickSpacing || 'auto'
  const startDate = element.timelineStart ?? element.startDate ?? '2000'
  const endDate = element.timelineEnd ?? element.endDate ?? '2025'
  const yearMode =
    ['year', '10year', '100year', '1000year'].includes(spacing) ||
    (spacing === 'auto' && /^-?\d+$/.test(String(startDate)))
  const items = (element.events || element.items || []).map((item) => ({
    ...item,
    title: item.title ?? item.label ?? '',
    imageUrl: item.imageUrl ?? item.image ?? '',
    connectorOffset: item.connectorLength ?? item.connectorOffset ?? element.connectorOffset ?? 0,
  }))

  const updateRange = (changes) => {
    const invalidKey = ['timelineStart', 'timelineEnd'].find(
      (key) =>
        key in changes && !yearMode && (!changes[key] || !Number.isFinite(Date.parse(changes[key])))
    )
    if (invalidKey) {
      setRangeError(invalidKey)
      return
    }
    setRangeError(null)
    const next = { ...changes }
    if (changes.timelineStart !== undefined) next.startDate = changes.timelineStart
    if (changes.timelineEnd !== undefined) next.endDate = changes.timelineEnd
    onUpdate(next)
  }

  const updateItems = (nextItems) => {
    onUpdate({
      events: nextItems.map((item) => ({
        ...item,
        connectorLength: item.connectorOffset ?? item.connectorLength ?? 0,
      })),
      items: nextItems.map((item) => ({
        ...item,
        label: item.title ?? item.label ?? '',
        image: item.imageUrl ?? item.image ?? '',
        connectorLength: item.connectorOffset ?? item.connectorLength ?? 0,
      })),
    })
  }

  const updateItem = (idx, changes) => {
    const next = [...items]
    next[idx] = { ...next[idx], ...changes }
    updateItems(next)
  }

  const removeItem = (idx) => {
    updateItems(items.filter((_, i) => i !== idx))
  }

  const addItem = () => {
    const startYear = parseInt(startDate) || 0
    const endYear = parseInt(endDate) || 2025
    const midDate = yearMode
      ? String(Math.round((startYear + endYear) / 2))
      : getSafeMidpointDate(startDate, endDate)
    updateItems([
      ...items,
      {
        id: crypto.randomUUID(),
        date: midDate,
        title: t('properties.timeline.newEvent'),
        description: '',
        imageUrl: '',
        side: items.length % 2 === 0 ? 'top' : 'bottom',
      },
    ])
  }

  return (
    <div className="mb-2.5">
      <div className="text-[11px] text-text-muted mb-1">{t('properties.timeline.tickSpacing')}</div>
      <Select
        aria-label={t('properties.timeline.tickSpacingAria')}
        className="w-full bg-card border border-border text-text-primary px-1.5 py-1 rounded-sm text-xs transition-colors focus:outline-none focus:border-accent mb-2"
        value={spacing}
        onChange={(e) => onUpdate({ tickSpacing: e.target.value })}
      >
        <option value="auto">{t('properties.timeline.auto')}</option>
        <option value="day">{t('properties.timeline.day')}</option>
        <option value="month">{t('properties.timeline.month')}</option>
        <option value="year">{t('properties.timeline.year')}</option>
        <option value="10year">{t('properties.timeline.tenYears')}</option>
        <option value="100year">{t('properties.timeline.hundredYears')}</option>
        <option value="1000year">{t('properties.timeline.thousandYears')}</option>
      </Select>

      <div className="grid grid-cols-2 gap-2 mb-2">
        <div>
          <div className="text-[11px] text-text-muted mb-1">
            {yearMode ? t('properties.timeline.startYear') : t('properties.timeline.start')}
          </div>
          {yearMode ? (
            <Input
              aria-label={t('properties.timeline.startYearAria')}
              type="number"
              className="w-full bg-card border border-border text-text-primary px-2.5 py-1.5 rounded-sm text-xs"
              value={parseInt(startDate) || 0}
              onChange={(e) =>
                updateRange({ timelineStart: String(parseInt(e.target.value) || 0) })
              }
            />
          ) : (
            <Input
              aria-label={t('properties.timeline.startDateAria')}
              type="date"
              required
              aria-invalid={rangeError === 'timelineStart' ? true : undefined}
              aria-describedby={rangeError === 'timelineStart' ? rangeErrorId : undefined}
              className="w-full bg-card border border-border text-text-primary px-2.5 py-1.5 rounded-sm text-xs"
              value={startDate || ''}
              onChange={(e) => updateRange({ timelineStart: e.target.value })}
            />
          )}
        </div>
        <div>
          <div className="text-[11px] text-text-muted mb-1">
            {yearMode ? t('properties.timeline.endYear') : t('properties.timeline.end')}
          </div>
          {yearMode ? (
            <Input
              aria-label={t('properties.timeline.endYearAria')}
              type="number"
              className="w-full bg-card border border-border text-text-primary px-2.5 py-1.5 rounded-sm text-xs"
              value={parseInt(endDate) || 0}
              onChange={(e) => updateRange({ timelineEnd: String(parseInt(e.target.value) || 0) })}
            />
          ) : (
            <Input
              aria-label={t('properties.timeline.endDateAria')}
              type="date"
              required
              aria-invalid={rangeError === 'timelineEnd' ? true : undefined}
              aria-describedby={rangeError === 'timelineEnd' ? rangeErrorId : undefined}
              className="w-full bg-card border border-border text-text-primary px-2.5 py-1.5 rounded-sm text-xs"
              value={endDate || ''}
              onChange={(e) => updateRange({ timelineEnd: e.target.value })}
            />
          )}
        </div>
      </div>
      {rangeError && (
        <p id={rangeErrorId} role="alert" className="text-[11px] text-red-400 mb-2">
          {t('properties.timeline.rangeError')}
        </p>
      )}

      <div className="grid grid-cols-3 gap-2 mb-2">
        <div>
          <div className="text-[10px] text-text-muted mb-1">
            {t('properties.timeline.lineColor')}
          </div>
          <ColorPicker
            aria-label={t('properties.timeline.lineColorAria')}
            value={element.lineColor || '#6366f1'}
            onChange={(e) => onUpdate({ lineColor: e.target.value })}
            className="w-full h-7 border border-border rounded cursor-pointer"
          />
        </div>
        <div>
          <div className="text-[10px] text-text-muted mb-1">
            {t('properties.timeline.dotsColor')}
          </div>
          <ColorPicker
            aria-label={t('properties.timeline.dotsColorAria')}
            value={element.dotColor || element.lineColor || '#6366f1'}
            onChange={(e) => onUpdate({ dotColor: e.target.value })}
            className="w-full h-7 border border-border rounded cursor-pointer"
          />
        </div>
        <div>
          <div className="text-[10px] text-text-muted mb-1">
            {t('properties.timeline.textColor')}
          </div>
          <ColorPicker
            aria-label={t('properties.timeline.textColorAria')}
            value={element.textColor || '#ffffff'}
            onChange={(e) => onUpdate({ textColor: e.target.value })}
            className="w-full h-7 border border-border rounded cursor-pointer"
          />
        </div>
      </div>

      <div className="text-[11px] text-text-muted mb-1">{t('common.fontSize')}</div>
      <FocusedAuthoringTextInput
        key={`${element.id}-timeline-font`}
        aria-label={t('properties.timeline.fontSizeAria')}
        type="number"
        min={8}
        max={24}
        className="w-16 bg-card border border-border text-text-primary px-2.5 py-1.5 rounded-sm text-xs mb-2"
        value={element.fontSize || 11}
        onChange={(e) => onUpdate({ fontSize: clampNumber(e.target.value, 8, 24, 11) })}
      />

      <div className="text-[11px] text-text-muted mb-1.5 font-medium">
        {t('properties.timeline.events')}
      </div>
      {items.map((item, idx) => (
        <div
          key={`${element.id || 'timeline'}-${item.id || 'event'}-${idx}`}
          className="bg-card border border-border rounded p-2 mb-1.5"
        >
          <div className="flex justify-between items-center mb-1">
            <span className="text-[10px] text-text-muted font-semibold">#{idx + 1}</span>
            <div className="flex gap-1 items-center">
              <Select
                aria-label={t('properties.timeline.eventSideAria', { num: idx + 1 })}
                className="text-[10px] px-1 py-0.5 bg-card border border-border rounded text-text-secondary"
                value={item.side || 'top'}
                onChange={(e) => updateItem(idx, { side: e.target.value })}
              >
                <option value="top">{t('common.top')}</option>
                <option value="bottom">{t('common.bottom')}</option>
              </Select>
              <button
                type="button"
                aria-label={t('properties.timeline.removeEventAria', { num: idx + 1 })}
                className="text-danger text-sm leading-none px-1 cursor-pointer"
                onClick={() => removeItem(idx)}
              >
                x
              </button>
            </div>
          </div>
          {yearMode ? (
            <Input
              aria-label={t('properties.timeline.eventYearAria', { num: idx + 1 })}
              type="number"
              className="w-full bg-card border border-border text-text-primary px-2 py-1 rounded-sm text-[11px] mb-1"
              value={parseInt(item.date) || 0}
              onChange={(e) => updateItem(idx, { date: String(parseInt(e.target.value) || 0) })}
              placeholder={t('properties.timeline.yearPlaceholder')}
            />
          ) : (
            <Input
              aria-label={t('properties.timeline.eventDateAria', { num: idx + 1 })}
              type="date"
              className="w-full bg-card border border-border text-text-primary px-2 py-1 rounded-sm text-[11px] mb-1"
              value={item.date || ''}
              onChange={(e) => updateItem(idx, { date: e.target.value })}
            />
          )}
          <Input
            aria-label={t('properties.timeline.eventTitleAria', { num: idx + 1 })}
            type="text"
            className="w-full bg-card border border-border text-text-primary px-2 py-1 rounded-sm text-[11px] mb-1"
            value={item.title || ''}
            placeholder={t('properties.timeline.labelPlaceholder')}
            onChange={(e) => updateItem(idx, { title: e.target.value })}
          />
          <Input
            aria-label={t('properties.timeline.eventDescAria', { num: idx + 1 })}
            type="text"
            className="w-full bg-card border border-border text-text-primary px-2 py-1 rounded-sm text-[11px] mb-1"
            value={item.description || ''}
            placeholder={t('properties.timeline.descPlaceholder')}
            onChange={(e) => updateItem(idx, { description: e.target.value })}
          />
          <Input
            aria-label={t('properties.timeline.eventImageAria', { num: idx + 1 })}
            type="text"
            className="w-full bg-card border border-border text-text-primary px-2 py-1 rounded-sm text-[11px] mb-1"
            value={item.imageUrl || ''}
            placeholder={t('properties.timeline.imagePlaceholder')}
            onChange={(e) => updateItem(idx, { imageUrl: e.target.value })}
          />
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] text-text-muted">
              {t('properties.timeline.connectorLength')}
            </span>
            <Input
              data-testid={`prop-timeline-connector-${idx}`}
              aria-label={t('properties.timeline.connectorLengthAria', { num: idx + 1 })}
              type="number"
              className="w-16 bg-card border border-border text-text-primary px-2 py-1 rounded-sm text-[11px]"
              value={item.connectorOffset ?? 0}
              onChange={(e) =>
                updateItem(idx, { connectorOffset: clampNumber(e.target.value, 0, 500, 0) })
              }
            />
          </div>
        </div>
      ))}
      <Button
        variant="secondary"
        className="w-full justify-center py-1.5 text-xs"
        onClick={addItem}
      >
        {t('properties.timeline.addEvent')}
      </Button>
    </div>
  )
}
