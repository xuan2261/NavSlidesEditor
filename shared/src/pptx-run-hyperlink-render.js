const { escapePlainText } = require('./content-safety')
const { resolveRunHyperlink } = require('./pptx-source-slide-references')
const { semanticDefinitions, semanticInstances } = require('./pptx-semantic-records')

// Only generated presentation output supplies this context; editor paint stays inert.
function runHyperlinkAttributes(run, presentation) {
  if (!presentation || !run?.hyperlinks) return ''
  const attributes = []
  for (const [trigger, link] of Object.entries(run.hyperlinks)) {
    const resolved = resolveRunHyperlink(presentation, link)
    if (resolved.status !== 'ready') continue
    const name = trigger === 'click' ? 'data-ns-action' : 'data-ns-hover-action'
    attributes.push(`${name}="${escapePlainText(JSON.stringify(resolved.action))}"`)
    if (trigger === 'click') attributes.push('role="link"', 'tabindex="0"')
    else attributes.push(`data-ns-hover-link="${escapePlainText(link.componentId)}"`)
  }
  return attributes.length ? ` ${attributes.join(' ')}` : ' aria-disabled="true"'
}
function textDocumentHasRunHyperlinks(document) {
  return Boolean(
    document?.paragraphs?.some((paragraph) => paragraph.runs?.some((run) => run.hyperlinks))
  )
}
function tableDocumentHasRunHyperlinks(table) {
  return Boolean(
    table?.rows?.some((row) =>
      row.cells?.some((cell) => textDocumentHasRunHyperlinks(cell.textDocument))
    )
  )
}
function presentationHasRunHyperlinks(presentation) {
  const semantic = presentation?.pptxSemantic
  if (!semantic) return false
  for (const [, definition] of semanticDefinitions(semantic)) {
    if (
      textDocumentHasRunHyperlinks(definition?.content?.textDocument) ||
      tableDocumentHasRunHyperlinks(definition?.content?.tableDocument)
    ) {
      return true
    }
  }
  for (const [, instance] of semanticInstances(semantic)) {
    const components = instance?.overrides?.components
    if (!components || typeof components !== 'object') continue
    for (const override of Object.values(components)) {
      if (
        textDocumentHasRunHyperlinks(override?.textDocument) ||
        tableDocumentHasRunHyperlinks(override?.tableDocument)
      ) {
        return true
      }
      const commands = override?.familyOperations?.commands
      if (
        Array.isArray(commands) &&
        commands.some(
          (command) =>
            textDocumentHasRunHyperlinks(command?.textDocument) ||
            command?.row?.cells?.some((cell) => textDocumentHasRunHyperlinks(cell?.textDocument)) ||
            command?.cells?.some((cell) => textDocumentHasRunHyperlinks(cell?.textDocument))
        )
      ) {
        return true
      }
    }
  }
  return false
}
module.exports = { runHyperlinkAttributes, presentationHasRunHyperlinks }
