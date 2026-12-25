import { mountDesk } from '../../src/operator/desk.mjs'

const snapshot = JSON.parse(document.getElementById('snapshot').textContent)
snapshot.overview.overview.sampleSessions = snapshot.calls.calls.length
const desk = mountDesk(async resource => {
  const [view, reference] = resource.split('/')
  if (!reference) return snapshot[view]
  const transaction = snapshot.transactions.transactions.find(row => String(row.revision) === reference)
  if (!transaction) throw new Error('transaction_not_found')
  return { transaction }
})
desk.open()
