import { useMemo } from 'react'
import { still } from '../neural-net/neural-net-runtime-bridge'
import { SvgElementRenderer } from '../canvas/element-renderers/svg-element-renderer'
import { sanitizeThumbnailSvg } from './thumbnail-markup-safety'

export function NeuralNetThumbnailPreview({ element, idPrefix, fallback = null }) {
  const width = Number(element?.width)
  const height = Number(element?.height)
  const aspect = width > 0 && height > 0 ? Math.round((width / height) * 100) / 100 : undefined
  const config = element?.neuralNetConfig

  const safeSvg = useMemo(() => {
    if (
      typeof still !== 'function' ||
      !config ||
      typeof config !== 'object' ||
      Array.isArray(config)
    ) {
      return null
    }
    try {
      const rawSvg = still(config, { aspect })
      const sanitized = rawSvg ? sanitizeThumbnailSvg(rawSvg) : ''
      return sanitized || null
    } catch {
      return null
    }
  }, [config, aspect])

  if (!safeSvg) return fallback
  return <SvgElementRenderer element={{ id: element.id, content: safeSvg }} idPrefix={idPrefix} />
}
