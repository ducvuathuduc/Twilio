import { test } from 'node:test'
import assert from 'node:assert/strict'
import { runScenarios } from '../harness/showcase/scenarios.mjs'

test('every studio choice has a measured result, unchanged neighbor, and receipt only after approval', async () => {
  const scenarios = await runScenarios()
  assert.equal(scenarios.length, 30)
  const ids = new Set()
  for (const item of scenarios) {
    const {site, hour, path, snapshots} = item
    const key = [site,hour,path].join('/')
    assert.ok(!ids.has(key))
    ids.add(key)
    assert.ok(['East','West'].includes(site))
    assert.ok([12,13,14].includes(hour))
    assert.ok(['approve','interrupt','expired','dropped','capacity'].includes(path))
    const final = snapshots.at(-1)
    const approved = path === 'approve' || path === 'dropped'
    assert.equal(final.receipts, Number(approved),key)
    assert.equal(final.locked,false,key)
    assert.equal(final[site], approved ? hour : site === 'East' ? 11 : 10,key)
    const other = site === 'East' ? 'West' : 'East'
    assert.equal(final[other],path === 'capacity' ? hour : other === 'East' ? 11 : 10,key)
    assert.equal(snapshots[0].receipts,0)
    assert.equal(snapshots[0][site],site === 'East' ? 11 : 10)
    if (approved) assert.equal(final.revision,1)
    if (path === 'dropped') {
      const blocked = snapshots.filter(row => row.locked)
      assert.equal(blocked.length,2)
      assert.ok(blocked.every(row=>row.receipts===1 && row.revision===1))
    }
    assert.doesNotMatch(JSON.stringify(item), /"pin"|"code"|sourceHash|digits|token|transcript/i)
  }
})
