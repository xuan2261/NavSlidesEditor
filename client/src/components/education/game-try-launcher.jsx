import { useState } from 'react'
import { getGameCapabilities } from 'revealjs-shared'
import { Button, ModalShell } from '../ui'
import NativeGameTryAdapter from './native-game-try-adapter'
import { useUiTranslation } from '../../i18n/ui-locale'

export default function GameTryLauncher({ element, effectiveSlideId, variables }) {
  const [open, setOpen] = useState(false)
  const { t } = useUiTranslation()
  if (!getGameCapabilities(element.gameType).local) return null
  return (
    <>
      <Button variant="secondary" className="w-full my-2" onClick={() => setOpen(true)}>
        {t('properties.game.tryGame')}
      </Button>
      {open && (
        <ModalShell
          title={t('properties.game.tryGame')}
          titleId="native-game-try-title"
          size="2xl"
          onClose={() => setOpen(false)}
        >
          <NativeGameTryAdapter
            element={element}
            effectiveSlideId={effectiveSlideId}
            variables={variables}
          />
        </ModalShell>
      )}
    </>
  )
}
