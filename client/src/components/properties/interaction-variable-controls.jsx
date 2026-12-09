import React, { useEffect, useRef, useState } from 'react'
import { normalizeInteractionVariables } from 'revealjs-shared'
import { Action, TextField, newId } from './game-authoring-fields'
import { useUiTranslation } from '../../i18n/ui-locale'

const numericFields = ['initialValue', 'min', 'max']
function validateDrafts(drafts) {
  const variables = drafts.map((item) => ({
    ...item,
    ...Object.fromEntries(
      numericFields.map((key) => [key, String(item[key] ?? '').trim() ? Number(item[key]) : NaN])
    ),
  }))
  return normalizeInteractionVariables(variables)
}

/** Invalid drafts remain editable locally; only a complete valid set is persisted. */
export default function InteractionVariableControls({ variables = [], onChange }) {
  const { t } = useUiTranslation()
  const signature = JSON.stringify(variables)
  const published = useRef(signature)
  const [drafts, setDrafts] = useState(variables)
  useEffect(() => {
    if (signature !== published.current) {
      published.current = signature
      setDrafts(variables)
    }
  }, [signature, variables])
  const validation = validateDrafts(drafts)
  function update(next) {
    setDrafts(next)
    const result = validateDrafts(next)
    if (!result.error) {
      published.current = JSON.stringify(result.variables)
      onChange?.(result.variables)
    }
  }
  function patch(index, key, value) {
    update(drafts.map((item, at) => (at === index ? { ...item, [key]: value } : item)))
  }
  return (
    <div className="space-y-2" data-interaction-variable-editor>
      <p className="text-xs text-text-muted">{t('properties.variables.description')}</p>
      {drafts.map((item, index) => (
        <fieldset key={item.id} className="space-y-1 rounded border border-border p-2">
          <legend className="text-xs text-text-muted">
            {t('properties.variables.legend', { num: index + 1 })}
          </legend>
          <TextField
            label={t('properties.variables.nameLabel', { num: index + 1 })}
            value={item.name}
            maxLength={80}
            onChange={(value) => patch(index, 'name', value)}
          />
          {[
            ['initialValue', 'initialValueLabel'],
            ['min', 'minLabel'],
            ['max', 'maxLabel'],
          ].map(([key, labelKey]) => (
            <TextField
              key={key}
              label={t(`properties.variables.${labelKey}`, { num: index + 1 })}
              type="number"
              step="any"
              min={-1_000_000_000}
              max={1_000_000_000}
              value={item[key]}
              onChange={(value) => patch(index, key, value)}
            />
          ))}
          <Action
            label={t('properties.variables.removeAria', { num: index + 1 })}
            onClick={() => update(drafts.filter((_, at) => at !== index))}
          >
            {t('common.remove')}
          </Action>
        </fieldset>
      ))}
      {validation.error && (
        <p role="alert" className="text-xs text-red-400">
          {validation.error}
        </p>
      )}
      <Action
        label={t('properties.variables.addVariable')}
        disabled={drafts.length >= 32}
        onClick={() =>
          update([
            ...drafts,
            {
              id: newId(),
              name: t('properties.variables.scorePrefix', { num: drafts.length + 1 }),
              initialValue: 0,
              min: 0,
              max: 1_000_000_000,
            },
          ])
        }
      >
        {t('properties.variables.addVariable')}
      </Action>
    </div>
  )
}
