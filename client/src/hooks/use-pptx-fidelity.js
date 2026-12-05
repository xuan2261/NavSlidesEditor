import { useCallback, useEffect, useState } from 'react'
import { api } from '../utils/api'

export function usePptxFidelity(presentation) {
  const [state, setState] = useState({ requestKey: null, contract: null, error: null })
  const [reloadKey, setReloadKey] = useState(0)

  const reload = useCallback(() => setReloadKey((value) => value + 1), [])

  const presentationId = presentation?.id
  const aggregateGeneration = presentation?.aggregateGeneration
  const hasPptxSource = Boolean(presentation?.pptxOriginal || presentation?.pptxSourceAvailable)
  const requestKey =
    presentationId && hasPptxSource
      ? `${presentationId}:${aggregateGeneration ?? ''}:${reloadKey}`
      : null

  useEffect(() => {
    let active = true
    if (!requestKey) {
      return () => {
        active = false
      }
    }

    api
      .getPptxFidelity(presentationId)
      .then((result) => {
        if (active) setState({ requestKey, contract: result, error: null })
      })
      .catch((err) => {
        if (active) {
          setState({
            requestKey,
            contract: null,
            error: err instanceof Error ? err.message : 'Unable to load PPTX fidelity',
          })
        }
      })
    return () => {
      active = false
    }
  }, [presentationId, requestKey])

  const settled = Boolean(requestKey && state.requestKey === requestKey)
  const currentContract =
    hasPptxSource && state.contract?.presentationId === presentationId ? state.contract : null

  return {
    contract: currentContract,
    loading: Boolean(requestKey && !settled),
    error: settled ? state.error : null,
    reload,
  }
}
