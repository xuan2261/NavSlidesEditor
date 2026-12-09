import React from 'react'
import { NumberField, TextField, ToggleField } from './game-authoring-fields'
import { useUiTranslation } from '../../i18n/ui-locale'

export default function GameDisplayFields({
  element,
  config,
  gameType,
  onChange,
  onUpdateElement,
}) {
  const { t } = useUiTranslation()
  return (
    <div className="space-y-2.5">
      <TextField
        label={t('properties.game.gameTitle')}
        value={config.title}
        onChange={(title) => onChange({ title })}
      />
      <TextField
        label={t('properties.game.gameBgColor')}
        type="color"
        value={element.backgroundColor || '#1a1a2e'}
        onChange={(backgroundColor) => onUpdateElement({ backgroundColor })}
      />
      <TextField
        label={t('properties.game.gameAccentColor')}
        type="color"
        value={element.accentColor || '#6366f1'}
        onChange={(accentColor) => onUpdateElement({ accentColor })}
      />
      <TextField
        label={t('properties.game.gameFontFamily')}
        value={element.fontFamily || 'sans-serif'}
        onChange={(fontFamily) => onUpdateElement({ fontFamily })}
      />
      <ToggleField
        label={t('properties.game.soundEffects')}
        value={element.showSoundEffects !== false}
        onChange={(showSoundEffects) => onUpdateElement({ showSoundEffects })}
      />
      {gameType === 'name-picker' && (
        <ToggleField
          label={t('properties.game.confettiAnimation')}
          value={config.showConfetti}
          onChange={(showConfetti) => onChange({ showConfetti })}
        />
      )}
      {['jeopardy', 'four-corners'].includes(gameType) && (
        <ToggleField
          label={t('properties.game.showTimer')}
          value={config.showTimer}
          onChange={(showTimer) => onChange({ showTimer })}
        />
      )}
      {Object.hasOwn(config, 'timerDuration') && (
        <NumberField
          label={t('properties.game.timerDuration')}
          value={config.timerDuration}
          min={1}
          max={86400}
          integer
          onChange={(timerDuration) => onChange({ timerDuration })}
        />
      )}
      {gameType === 'scattergories' && (
        <NumberField
          label={t('properties.game.timePerRound')}
          value={config.timePerRound}
          min={1}
          max={86400}
          integer
          onChange={(timePerRound) => onChange({ timePerRound })}
        />
      )}
    </div>
  )
}
