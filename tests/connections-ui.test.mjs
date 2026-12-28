import assert from 'node:assert/strict'
import test from 'node:test'
import {connectionGroups} from '../harness/manage/connections-ui.mjs'

test('connection summaries keep the receipt provider and case delivery status independent', () => {
  const activity = {providers: [{id: 'hubspot', configured: true, detail: 'discarded'}]}
  const tools = [{id: 'hubspot', enabled: false}]
  const summary = connectionGroups(activity, {tools}, true)
  assert.deepEqual(summary.map(group => group.name), ['Speech & recognition','Models','Phone','Business systems'])
  const row = summary.at(-1).entries.find(provider => provider.id === 'hubspot')
  assert.equal(row.configured, true)
  assert.equal(row.caseDelivery, 'Off')
  assert.doesNotMatch(JSON.stringify(summary), /discarded/)
})

test('members see case capability only and unavailable provider configuration stays unknown', () => {
  const activity = {providers: [{id: 'cartesia', configured: true}]}
  const summary = connectionGroups(activity, {tools: [{id: 'hubspot', enabled: true}]}, false)
  assert.equal(summary.length, 1)
  assert.equal(summary[0].entries.length, 1)
  assert.equal(summary[0].entries[0].visible, false)
  assert.equal(summary[0].entries[0].caseDelivery, 'Enabled')
  assert.equal(connectionGroups({}, {}, true)[0].entries[0].visible, false)
})
