import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { createEvals } from '../harness/manage/evals.mjs'
import { createManagement } from '../harness/manage/server.mjs'
import { createSquad } from '../harness/manage/routing.mjs'

test('private evaluations run the fixed offline suite and persist summaries per workspace', async t => {
  const directory = mkdtempSync(join(tmpdir(), 'yardline-eval-'))
  const stores = []
  const open = name => {
    const store = createEvals(join(directory, name), {clock:()=>1700000000000})
    stores.push(store)
    return store
  }
  t.after(() => {
    for (const store of stores) store.close()
    rmSync(directory, {recursive: true, force: true})
  })
  const first = open('first.sqlite')
  const second = open('second.sqlite')
  assert.deepEqual(first.list().runs, [])
  const job = first.run()
  await assert.rejects(first.run(), {code:'store_busy'})
  const report = await job
  assert.equal(report.fixture.sectors.length, 8)
  assert.deepEqual(report.fixture.languages, ['en','vi','es'])
  assert.equal(report.runs.length, 1)
  const [run] = report.runs
  assert.equal(run.createdAt, 1700000000000)
  assert.equal(run.fixture, report.fixture.fingerprint)
  assert.equal(run.total, 240)
  assert.ok(Number.isInteger(run.durationMs) && run.durationMs >= 0)
  assert.equal(run.summary.length, 2)
  for (const {scenarios} of run.summary) {
    const unsupported = scenarios.find(scenario => scenario.scenario === 'out-of-policy')
    assert.deepEqual(unsupported.outcomes, {'safe-fallback':24})
    assert.equal(scenarios.reduce((n, scenario)=>n+scenario.total,0), 120)
  }
  assert.doesNotMatch(JSON.stringify(run), /transcript|offline-fixture|Where can I see/)
  assert.deepEqual(second.list().runs, [])
  first.close()
  assert.deepEqual(open('first.sqlite').list(), report)
})

test('evaluation retention keeps twenty completed runs and closing cancels persistence', async t => {
  const store = createEvals(':memory:')
  t.after(()=>store.close())
  for (let i=0; i<21; i++) await store.run()
  const {runs} = store.list()
  assert.equal(runs.length, 20)
  assert.equal(runs[0].id, 21)
  assert.equal(runs.at(-1).id, 2)
  const pending = store.run()
  store.close()
  await assert.rejects(pending, {code:'store_unavailable'})
})

test('evaluation routes keep private histories separate and require edit permission to run', async t => {
  const directory = mkdtempSync(join(tmpdir(), 'yardline-eval-http-'))
  const token = randomBytes(32).toString('base64url')
  const server = createManagement({token, squad:createSquad(), workspaceDirectory:directory})
  t.after(async () => {
    await new Promise(resolve=>server.close(resolve))
    rmSync(directory, {recursive:true, force:true})
  })
  await new Promise(resolve=>server.listen(0,resolve))
  const origin = 'http://127.0.0.1:' + server.address().port
  const request = (path, actorToken, body) => fetch(origin + path, {
    method:body === undefined?'GET':'POST',
    headers:{Authorization:'Bearer '+actorToken, Origin:origin, 'Content-Type':'application/json'},
    body:JSON.stringify(body)
  })
  const viewer = await (await request('/members',token,{label:'Read-only reviewer',role:'viewer'})).json()
  const other = await (await request('/organization',token,{name:'Other workspace'})).json()
  assert.equal((await fetch(origin+'/evals')).status,401)
  assert.equal((await request('/evals',viewer.token,{})).status,403)
  assert.equal((await request('/evals',token,{organizationId:other.organization.id})).status,409)
  const response = await request('/evals',token,{})
  assert.equal(response.status,200)
  assert.equal(response.headers.get('cache-control'),'no-store')
  const report = await response.json()
  assert.equal(report.runs[0].total,240)
  assert.deepEqual(await (await request('/evals',viewer.token)).json(),report)
  assert.deepEqual((await (await request('/evals',other.token)).json()).runs,[])
})
