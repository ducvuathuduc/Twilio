import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { test } from 'node:test'
import { makeSample } from '../harness/showcase/sample.mjs'
import { buildShowcase } from '../harness/showcase/build.mjs'
import { catalog } from '../harness/manage/catalog.mjs'

test('public Yardline build has only sample pages and assets, with no private client or API', async () => {
  const { files, headers } = await buildShowcase()
  assert.deepEqual(Object.keys(files).sort(), [
    'index.html', 'landing.css', 'landing.mjs', 'dispatch.webp', 'desk.html', 'styles.css',
    'desk.mjs', 'snapshot.mjs', 'handset.html', 'handset.css', 'tour.mjs', 'replay.html', 'ledger.html',
    'calls.html','studio.html','integrations.html','developers.html','safety.html','delivery.json',
    'jobsite.webp','dispatch.m4a','mark.svg','site.mjs','studio.mjs','integrations.mjs','dispatch-events.mjs',
    'inter.woff2','manrope.woff2','inter-license.txt','manrope-license.txt','motion.webp','workspace.css','workspace-ui.mjs',
    'voices.mjs','voices.html','assistants.html','observe.mjs','logs.html','workflows.html',
    'businesses.html','businesses.mjs','example-0-0.m4a','example-0-1.m4a','example-0-2.m4a',
    'docs.html','docs-ui.mjs','docs.css',
    ...['retail','logistics','hotel','bike','automotive','telecom','education','home-services','restaurant','electronics-repair','hvac'].flatMap(industry =>
      ['en','vi','es'].map(language => 'yardline-'+industry+'-'+language+'.json')),
    ...catalog.filter(t=>t.language==='en').map(t=>'care-'+t.industry+'.m4a'),
    ...catalog.filter(t=>t.language==='vi').flatMap(t=>[0,1,2].map(i=>'vi-'+t.industry+'-'+i+'.m4a')),
    'example-1-0.m4a','example-1-1.m4a','example-1-2.m4a',
    'metrics.html','evaluations.html','checks.mjs','squads.html','squads.css','squads.mjs','issues.html','boards.html','sessions.html','chat-logs.html','outputs.html','monitors.html','chat.html','inspect.mjs',
    ...['savannah','jameson','cathy','jo','dorothy','henry','kira','jordan','vi'].map(name=>'voice-'+name+'.m4a')
  ].sort())
  const home = files['index.html']
  assert.match(home,/href="\/docs"/)
  assert.match(files['docs.html'],/id="docs-search"/)
  assert.match(files['docs.html'],/YARDLINE_POST_CALL_FILE/)
  assert.equal(catalog.length,33)
  for(const {industry} of catalog.filter(item=>item.language==='en')){
    assert.ok(home.includes('value="'+industry+'"'))
    assert.ok(files['businesses.html'].includes('id="sample-'+industry+'"'))
    assert.equal(files['care-'+industry+'.m4a'].subarray(4,8).toString(),'ftyp')
  }
  for (const {industry,language,entries} of catalog) {
    const path = 'yardline-'+industry+'-'+language+'.json'
    assert.deepEqual(JSON.parse(files[path]),entries)
    assert.ok(files['businesses.html'].includes('href="/'+path+'" download'),path)
    assert.ok(files['businesses.html'].includes('<dt>'+entries[0].question+'</dt>'),path)
  }
  for (const marker of ['class="platform','class="connect','class="controls','class="outcomes','class="baseline']) {
    assert.ok(home.includes(marker), marker)
  }
  for (const page of ['chat-logs','boards','issues','sessions']) {
    assert.equal(JSON.parse(files[page+'.html'].match(/id="run-list">(.+)<\/script>/)[1]).length,30)
  }
  assert.equal((home.match(/<polyline/g) || []).length,4)
  assert.equal((files['assistants.html'].match(/data-tab="/g) || []).length,8)
  assert.deepEqual(JSON.parse(files['outputs.html'].match(/id="event-data">(.+)<\/script>/)[1]),JSON.parse(files['delivery.json']))
  assert.equal(JSON.parse(files['monitors.html'].match(/id="timings">(.+)<\/script>/)[1]).length,24)
  assert.match(headers['Permissions-Policy'], /microphone=\(\)/)
  assert.match(headers['Content-Security-Policy'], /default-src 'none'/)
  assert.match(headers['Content-Security-Policy'], /media-src 'self'/)
  assert.equal(files['dispatch.m4a'].subarray(4,8).toString(),'ftyp')
  for (const [name, body] of Object.entries(files)) {
    if (name.endsWith('.woff2')) {
      assert.equal(body.subarray(0,4).toString(),'wOF2')
      assert.match(files[name.replace('.woff2','-license.txt')],/SIL OPEN FONT LICENSE/i)
      continue
    }
    if (name.endsWith('.m4a')) {
      assert.equal(body.subarray(4,8).toString(),'ftyp')
      continue
    }
    if (name.endsWith('.webp')) continue
    if (name.endsWith('.html')) assert.match(body, /<title>Yardline/)
    assert.doesNotMatch(body, /operator token|sign-in|access-token|Bearer |WebSocket|\/api\/|getUserMedia|<iframe|\.sqlite\b|https?:\/\/127\.0\.0\.1/i)
    for (const [, target] of body.matchAll(/(?:href|src)="\/([^"#]*)(?:#[^"]*)?"/g)) {
      const [path,query]=target.split('?')
      if (query!==undefined) {
        assert.equal(path,'docs')
        assert.match(query,/^topic=[a-z0-9-]+$/)
        assert.ok(files['docs.html'].includes('data-topic="'+query.slice(6)+'"'))
      }
      assert.ok(Object.hasOwn(files, path || 'index.html') || Object.hasOwn(files, path + '.html'), path)
    }
  }
  assert.doesNotMatch(files['handset.html'], /<input|data-digit/)
  const json = files['desk.html'].match(/<script id="snapshot" type="application\/json">(.+)<\/script>/)[1]
  const { overview, orders, audit } = JSON.parse(json)
  assert.deepEqual(overview.overview.orders, orders.orders)
  const id = audit.receipts[0].id
  assert.equal(JSON.parse(files['delivery.json']).id,id)
  assert.equal(JSON.parse(files['studio.html'].match(/id="runs">(.+)<\/script>/)[1]).length,30)
  assert.ok(files['ledger.html'].includes(id))
  for (const name of ['handset.html', 'replay.html']) assert.ok(files[name].includes(id.slice(-4)))
})

test('showcase builds its five views, replay and report from a fresh synthetic desk', async t => {
  const directory = mkdtempSync(join(tmpdir(), 'pourshift-showcase-test-'))
  const path = join(directory, 'other.sqlite')
  const db = new DatabaseSync(path)
  db.exec(`CREATE TABLE orders (site TEXT, hour INTEGER, status TEXT, version INTEGER);
    INSERT INTO orders VALUES ('EXCLUDED-LEDGER-SENTINEL', 4, 'pending', 5);`)
  db.close()
  const previousPath = process.env.LEDGER_PATH
  process.env.LEDGER_PATH = path
  t.after(() => {
    if (previousPath === undefined) delete process.env.LEDGER_PATH
    else process.env.LEDGER_PATH = previousPath
    rmSync(directory, { recursive: true, force: true })
  })

  const { snapshot, replay, ledger } = await makeSample()
  const frames = JSON.parse(replay.match(/<script type="application\/json" id="trace">(.+)<\/script>/)[1])
  assert.deepEqual(frames.map(frame => frame.event), ['draft', 'interrupt', 'replace', 'commit', 'recover'])
  assert.deepEqual(frames.map(frame => frame.receipts), [0, 0, 0, 1, 1])
  assert.deepEqual(frames.map(frame => frame.pendingRecovery), [false, false, false, true, false])

  const { overview, orders, transactions, calls, audit } = snapshot
  assert.deepEqual(Object.keys(snapshot), ['overview', 'orders', 'transactions', 'calls', 'audit'])
  assert.equal(overview.overview.activeCalls, 0)
  assert.equal(overview.overview.recovery, null)
  const slots = Object.fromEntries(orders.orders.map(({ site, hour, version }) => [site, [hour, version]]))
  assert.deepEqual(slots, { West: [10, 1], East: [13, 2] })
  assert.deepEqual(slots, { West: frames.at(-1).west, East: frames.at(-1).east })

  assert.deepEqual(transactions.transactions.map(({ revision, site, status }) => [revision, site, status]),
    [[2, 'East', 'committed'], [1, 'West', 'invalidated']])
  const [east, west] = transactions.transactions
  assert.equal(west.receipt, null)
  assert.deepEqual(audit.receipts, [east.receipt])
  assert.equal(east.receipt.id.slice(-4), frames.at(-1).suffix)
  assert.ok(ledger.includes(east.receipt.id))
  assert.match(ledger, /11:00<\/td><td>13:00/)
  assert.equal(calls.calls.length, 2)
  assert.ok(calls.calls.every(call => !call.active))
  assert.deepEqual(calls.calls[0].timeline.filter(event => event.type === 'receipt_playback_ack').map(event => event.revision), [2])
  assert.ok(calls.calls[1].timeline.some(event => event.type === 'invalidated' && event.revision === 1))

  for (const artifact of [JSON.stringify(snapshot), replay, ledger]) {
    assert.ok(!artifact.includes(path))
    assert.ok(!artifact.includes('EXCLUDED-LEDGER-SENTINEL'))
    assert.doesNotMatch(artifact, /Bearer |https?:\/\/127\.0\.0\.1|\.(?:sqlite|env\.local)\b|"(?:(?:access|auth)?token|pin|code|challenge|transcript|digit|timing|sourceHash|source_hash|phoneNumber|callerId)"\s*:/i)
  }

  const repeated = await makeSample()
  const [newReceipt] = repeated.snapshot.audit.receipts
  assert.notEqual(newReceipt.id, east.receipt.id)
  assert.ok(repeated.ledger.includes(newReceipt.id))
  assert.ok(!repeated.ledger.includes(east.receipt.id))
})
test('dial-in appears only on explicit public builds and never bundles the management interface',async()=>{
  const {files}=await buildShowcase({publicLine:{number:'+12025550101',until:'2027-02-17T01:00:00.000Z'}})
  assert.match(files['index.html'],/href="tel:\+12025550101"/)
  assert.match(files['index.html'],/data-until="2027-02-17T01:00:00.000Z"/)
  assert.match(files['index.html'],/data-open-line/)
  assert.match(files['businesses.html'],/href="\/#call-guide"/)
  assert.deepEqual([...files['index.html'].matchAll(/<kbd>(\d)<\/kbd>/g)].map(m=>m[1]),['1','2','3'])
  assert.ok(!Object.keys(files).some(file=>file.includes('provider-ui')||file.includes('manage')))
  assert.ok(files['squads.html'].includes('Schedule lookup'))
  assert.ok(!files['squads.html'].includes('management-token'))
})
