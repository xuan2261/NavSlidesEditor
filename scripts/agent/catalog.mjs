import { readTools } from './read-tools.mjs'
import { deckTools } from './deck-tools.mjs'
import { lifecycleTools } from './lifecycle-tools.mjs'
import { fileTools } from './file-tools.mjs'
import { reviewTools } from './review-tools.mjs'
import { translateTools } from './translate-tools.mjs'

export const tools = [
  ...readTools,
  ...deckTools,
  ...lifecycleTools,
  ...fileTools,
  ...reviewTools,
  ...translateTools,
]
export function findTool(name) {
  return tools.find((t) => t.name === name.replaceAll('-', '_'))
}
