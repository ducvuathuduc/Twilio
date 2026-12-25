import { randomInt, randomUUID } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { Engine } from '../../src/engine.mjs'
import { Relay } from '../../src/relay.mjs'

// Each branch has an isolated desk. The web client can only select a trace.
// The deterministic keypad path exercises approval without live providers.
const paths = ['approve', 'interrupt', 'expired', 'dropped', 'capacity']

async function run(site, hour, path) {
  const filename = 'file:' + randomUUID() + '?mode=memory&cache=shared'
  const pin = String(randomInt(100000,1000000))
  let now = Date.now()
  const connect = () => new Relay(new Engine({path:filename, pin, now:()=>now}), () => {
    throw Error('Unexpected inference in scenario')
  })
  const reader = new DatabaseSync(filename)
  let call = connect()
  const snapshots = []
  const keys = async sequence => {
    let answer
    for (const digit of sequence) answer = await call.receive({type:'dtmf',digit})
    return answer
  }
  const play = value => call.receive({type:'info',name:'tokensPlayed',value})
  function observe(step) {
    const orders = reader.prepare('SELECT site,hour FROM orders ORDER BY site').all()
    const receipt = reader.prepare('SELECT count(*) n, max(revision) revision FROM receipts').get()
    const locked = Boolean(reader.prepare('SELECT 1 FROM voice_recovery').get())
    snapshots.push({step, East:orders[0].hour, West:orders[1].hour, receipts:receipt.n, revision:receipt.revision, locked})
  }
  try {
    await keys(pin)
    observe('start')
    const draft = await keys('#' + (site==='East'?'2':'1') + (hour-11))
    const approval = draft.match(/(\d \d \d \d)\.$/)?.[1].replaceAll(' ','')
    if (!approval) throw Error('Missing simulated proposal')
    observe('draft')
    if (path === 'interrupt') {
      await play(draft.slice(0,12))
      await call.receive({type:'interrupt'})
      await play(draft)
      await keys(approval)
      observe('revoked')
    } else {
      await play(draft)
      if (path === 'expired') now += 61000
      if (path === 'capacity') {
        // Simulate another operator taking the slot after readback.
        reader.prepare('UPDATE orders SET hour=?, version=version+1 WHERE site!=?').run(hour,site)
        observe('taken')
      }
      const response = await keys(approval)
      if (path === 'dropped') {
        call.close()
        call = connect()
        await keys(pin)
        observe('reconnected')
        await keys('*9#')
        observe('incorrect')
        const recovered = await keys('*1#')
        await play(recovered)
        observe('recovered')
      } else {
        await play(response)
        observe(path === 'approve' ? 'verified' : path)
      }
    }
    const last = snapshots.at(-1)
    const expected = path === 'approve' || path === 'dropped'
    if (last.locked || last.receipts !== Number(expected) || (last[site] === hour) !== expected) {
      throw Error('Unsafe sample outcome')
    }
    return { site, hour, path, snapshots }
  } finally {
    call.close()
    reader.close()
  }
}

export async function runScenarios() {
  const rows = []
  for (const site of ['West','East']) {
    for (const hour of [12,13,14]) {
      for (const path of paths) rows.push(await run(site,hour,path))
    }
  }
  return rows
}
