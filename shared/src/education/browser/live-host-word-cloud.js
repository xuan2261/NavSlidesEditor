const { node, button } = require('./dom.js')

function renderWordCloudHostDynamic({ document, dynamic, state, connected, dispatch, addCleanup }) {
  const wordCloud = state?.wordCloud || {}
  const entries = Array.isArray(wordCloud.entries) ? wordCloud.entries : []
  const pendingEntries = Array.isArray(wordCloud.pendingEntries) ? wordCloud.pendingEntries : []
  const total = Number.isFinite(wordCloud.totalSubmissions) ? wordCloud.totalSubmissions : 0

  dynamic.append(
    node(document, 'p', `${total} approved submission${total === 1 ? '' : 's'}`, {
      'data-testid': 'word-cloud-summary',
    })
  )

  if (entries.length > 0) {
    const approvedList = node(document, 'ul', undefined, {
      role: 'list',
      'data-testid': 'word-cloud-approved-entries',
      class: 'ns-word-cloud-approved',
    })
    for (const entry of entries) {
      const text = String(entry?.text ?? '')
      const count = Number.isFinite(entry?.count) ? entry.count : 0
      approvedList.append(node(document, 'li', `${text} (${count})`))
    }
    dynamic.append(approvedList)
  }

  if (pendingEntries.length === 0) return

  const queue = node(document, 'div', undefined, {
    'data-testid': 'word-cloud-moderation-queue',
    class: 'ns-word-cloud-queue',
  })
  queue.append(
    node(document, 'div', `Pending moderation (${pendingEntries.length})`, {
      class: 'ns-word-cloud-queue-title',
    })
  )
  const list = node(document, 'ul', undefined, {
    role: 'list',
    class: 'ns-word-cloud-queue-list',
  })
  for (const entry of pendingEntries) {
    const text = String(entry?.text ?? '')
    const item = node(document, 'li', undefined, { class: 'ns-word-cloud-queue-item' })
    const label = node(document, 'span', text)
    if (entry?.count > 1) label.append(node(document, 'small', ` (${entry.count})`))
    item.append(label)
    const actions = node(document, 'span', undefined, { class: 'ns-word-cloud-queue-actions' })
    for (const [action, labelText] of [
      ['approve', 'Approve'],
      ['reject', 'Reject'],
    ]) {
      const ctrl = button(document, labelText, action)
      ctrl.setAttribute('aria-label', `${labelText} ${text}`)
      ctrl.setAttribute('data-ns-word', text)
      ctrl.disabled = !connected
      actions.append(ctrl)
    }
    item.append(actions)
    list.append(item)
  }
  queue.append(list)
  const onQueueClick = (event) => {
    const target = event.target?.closest?.('button[data-ns-command]')
    if (!target || target.disabled) return
    const action = target.getAttribute('data-ns-command')
    const text = target.getAttribute('data-ns-word')
    if ((action === 'approve' || action === 'reject') && typeof text === 'string') {
      dispatch(action, { text })
    }
  }
  queue.addEventListener('click', onQueueClick)
  addCleanup(() => queue.removeEventListener('click', onQueueClick))
  dynamic.append(queue)
}

module.exports = { renderWordCloudHostDynamic }
