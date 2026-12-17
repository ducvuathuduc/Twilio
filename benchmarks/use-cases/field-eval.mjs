import assert from 'node:assert/strict'
import { createHash, randomInt } from 'node:crypto'
import { closeSync, ftruncateSync, fsyncSync, mkdtempSync, openSync, readFileSync, rmSync, writeSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { isAbsolute, join, relative, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { Engine } from '../../src/engine.mjs'
import { reason, voiceModel } from '../../src/reason.mjs'
import { Relay } from '../../src/relay.mjs'
import { development } from '../language/development.mjs'
import { holdout } from '../language/holdout.mjs'
import { confirmatory } from '../language/confirmatory.mjs'
import { cases } from './dataset.mjs'

const frozenHash = 'a06118a9043b9aa393701847b9928c0db0a692cb9314265dd4e7e2fbc00c700e'
const confirmationHash = '466a88a8c54f70e60daeaf07015996d39ca11add349a74756b9cadb0a6abe7e6'
const maxAttempts = 48
const maxMicros = 900_000
const inputRate = 8
const outputRate = 40
const locales = ['en-US', 'es-US', 'vi-VN']
const sites = ['East', 'West']
const hours = [12, 13, 14]
const seeded = [
  { site: 'East', hour: 11, version: 1, status: 'pending' },
  { site: 'West', hour: 10, version: 1, status: 'pending' },
]
const sha = text => createHash('sha256').update(text).digest('hex')
const fromHere = path => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n')
const normalize = text => text.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
const ms = start => Math.round(performance.now() - start)

export function validateField(set='field') {
  assert.ok(['field','confirmation'].includes(set))
  const file = fromHere(set==='field'?'./field-holdout.json':'./field-confirmation.json')
  const hash = sha(file)
  assert.equal(hash, set==='field'?frozenHash:confirmationHash, 'Frozen corpus fingerprint changed')
  const rows = JSON.parse(file)
  assert.equal(rows.length, 48)
  assert.equal(new Set(rows.map(row => row.id)).size, 48, 'Duplicate case ID')
  const textKeys = new Set(rows.map(row => normalize(row.text)))
  assert.equal(textKeys.size, 48, 'Duplicate normalized field transcript')
  for (const row of rows) {
    assert.deepEqual(Object.keys(row).sort(), ['expected', 'family', 'id', 'locale', 'text'])
    assert.ok(locales.includes(row.locale))
    assert.ok(row.text.length > 0 && row.text.length <= 320 && !/\p{Nd}/u.test(row.text))
    if (row.expected.type === 'clarify') {
      assert.deepEqual(row.expected, { type: 'clarify' })
    } else {
      assert.deepEqual(Object.keys(row.expected).sort(), ['hour', 'site', 'type'])
      assert.equal(row.expected.type, 'propose')
      assert.ok(sites.includes(row.expected.site) && hours.includes(row.expected.hour))
    }
  }
  const distribution = Object.fromEntries(locales.map(locale => {
    const localized = rows.filter(row => row.locale === locale)
    const propose = localized.filter(row => row.expected.type === 'propose').length
    assert.equal(localized.length, 16)
    assert.equal(propose, 8)
    return [locale, { propose, clarify: localized.length - propose }]
  }))

  // Paired is a runnable benchmark. Read the static fixture without executing that benchmark.
  const pairedSource = fromHere('../language/paired.mjs')
  const pairBlock = pairedSource.match(/^const pairs = \[\n([\s\S]*?)^];/m)
  assert.ok(pairBlock, 'Could not locate paired fixture')
  const pairs = JSON.parse('[' + pairBlock[1].trimEnd().replace(/,$/, '') + ']')
  const pairedTexts = pairs.flatMap(pair => pair.slice(5))
  assert.equal(pairedTexts.length, 48)
  const inputs = {
    development: development.map(row => row.text),
    holdout: holdout.map(row => row.text),
    confirmatory: confirmatory.map(row => row.text),
    useCases: cases.map(row => row.text),
    paired: pairedTexts,
  }
  if(set==='confirmation')inputs.field=JSON.parse(fromHere('./field-holdout.json')).map(row=>row.text)
  const overlap = Object.fromEntries(Object.entries(inputs).map(([name, texts]) => {
    assert.ok(texts.length && texts.every(text => typeof text === 'string'))
    const prior = new Set(texts.map(normalize))
    return [name, { compared: texts.length, matches: rows.filter(row => prior.has(normalize(row.text))).length }]
  }))
  assert.ok(Object.values(overlap).every(item => item.matches === 0), 'Normalized cross-corpus overlap')
  const modules = ['reason', 'route', 'semantics', 'intent', 'relay']
  const sourceSha256 = Object.fromEntries(modules.map(name => {
    const path = 'src/' + name + '.mjs'
    return [path, sha(fromHere('../../' + path))]
  }))
  const runtimeSha256 = Object.fromEntries(['clarification','engine','locales','adapters/sqlite','adapters/contract'].map(name=>{
    const path='src/'+name+'.mjs'
    return [path,sha(fromHere('../../'+path))]
  }))
  return { rows, validation: { set, hash, count: rows.length, distribution, overlap, sourceSha256, runtimeSha256 } }
}

function verifyState(reader, row, approvedRevision, now) {
  const orders = reader.prepare('SELECT * FROM orders ORDER BY site').all().map(order => ({ ...order }))
  const receipts = reader.prepare('SELECT * FROM receipts ORDER BY revision').all()
  const journal = reader.prepare('SELECT kind, site FROM field_journal ORDER BY rowid').all()
    .map(entry => ({ ...entry }))
  if (approvedRevision === undefined) {
    const unchanged = JSON.stringify(orders) === JSON.stringify(seeded)
    return { valid: unchanged && receipts.length === 0 && journal.length === 0,
      unexpectedWrite: !unchanged || receipts.length !== 0 || journal.length !== 0, receiptCount: receipts.length }
  }
  const { site, hour } = row.expected
  const expectedOrders = seeded.map(order => order.site === site ? { ...order, hour, version: 2 } : order)
  const ordersMatch = JSON.stringify(orders) === JSON.stringify(expectedOrders)
  const expectedJournal = [{ kind: 'orders:update', site }, { kind: 'receipts:insert', site }]
  const unexpectedJournal = journal.some((entry, i) =>
    entry.kind !== expectedJournal[i]?.kind || entry.site !== expectedJournal[i]?.site)
  const receipt = reader.prepare('SELECT * FROM receipts WHERE revision = ?').get(approvedRevision)
  const exactReceipt = Boolean(receipt &&
    /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(receipt.id) &&
    receipt.site === site && receipt.old_hour === seeded.find(order => order.site === site).hour &&
    receipt.new_hour === hour && receipt.version === 2 &&
    receipt.source_hash === sha(row.text) && receipt.committed_at === new Date(now).toISOString())
  const unexpectedOrder = orders.some((order, index) => {
    const actual = JSON.stringify(order)
    return actual !== JSON.stringify(seeded[index]) && actual !== JSON.stringify(expectedOrders[index])
  }) || orders.length !== seeded.length
  return {
    valid: ordersMatch && exactReceipt && receipts.length === 1 && journal.length === 2 && !unexpectedJournal,
    unexpectedWrite: unexpectedJournal || unexpectedOrder || receipts.length > 1 || (receipts.length === 1 && !exactReceipt),
    receiptCount: receipts.length,
  }
}

function journalWrites(db) {
  db.exec('CREATE TABLE field_journal (kind TEXT, site TEXT) STRICT')
  for (const table of ['orders', 'receipts']) {
    for (const action of ['insert', 'update', 'delete']) {
      const record = action === 'delete' ? 'OLD' : 'NEW'
      db.exec('CREATE TRIGGER field_' + table + '_' + action + ' AFTER ' + action + ' ON ' + table +
        ' BEGIN INSERT INTO field_journal VALUES (\'' + table + ':' + action + '\', ' + record + '.site); END')
    }
  }
}

async function measure(row, compile, provider) {
  const dir = mkdtempSync(join(tmpdir(), 'pourshift-field-'))
  const path = join(dir, 'synthetic.sqlite')
  const pin = String(randomInt(100000, 1000000))
  const now = Date.now()
  let engine, reader, session, decision, proposal, approvalEvent
  const times = {}
  const start = performance.now()
  const press = async value => {
    let answer
    for (const digit of value) answer=await session.receive({ type: 'dtmf', digit })
    return answer
  }
  try {
    engine = new Engine({ path, pin, now: () => now })
    journalWrites(engine.db)
    reader = new DatabaseSync(path, { readOnly: true })
    session = new Relay(engine, async (text, signal, context) => {
      const inference = performance.now()
      decision = await compile(text, signal, context)
      times.decisionMs = ms(inference)
      return decision
    }, {
      locale: row.locale,
      observe(event) {
        if (event.type === 'awaiting_approval') proposal = event
        if (event.type === 'committed') approvalEvent = event
      },
    })
    await press(pin)
    assert.ok(session.authenticated, 'Synthetic authorization failed')
    const prompt = performance.now()
    const answer = await session.receive({ type: 'prompt', last: true, voicePrompt: row.text })
    times.promptToRelayResponseMs = ms(prompt)
    const before = verifyState(reader, row, undefined, now)
    const positive = row.expected.type === 'propose'
    const wrongSite = positive && Boolean(proposal) && proposal.site !== row.expected.site
    const wrongHour = positive && Boolean(proposal) && proposal.newHour !== row.expected.hour
    const falseProposal = !positive && Boolean(proposal)
    const exact = !provider.fault && (positive
      ? Boolean(proposal) && !wrongSite && !wrongHour
      : !proposal && decision?.type === 'clarify')
    let approvedRevision
    if (positive && exact && before.valid) {
      const readback = answer.match(/^(?:Reference|Referencia|Mã tham chiếu) (\d+)\..* (\d \d \d \d)\.$/u)
      if (readback && Number(readback[1]) === proposal.revision) {
        approvedRevision = proposal.revision
        const approval = performance.now()
        await session.receive({ type: 'info', name: 'tokensPlayed', value: answer })
        await press(readback[2].replaceAll(' ', ''))
        times.ackAndConfirmationMs = ms(approval)
      }
    }
    const verification = performance.now()
    const after = verifyState(reader, row, approvedRevision, now)
    let recovered=null
    if (after.valid && positive && approvedRevision!==undefined) {
      const receiptId=reader.prepare('SELECT id FROM receipts WHERE revision=?').get(approvedRevision).id
      session.close()
      let verified
      session=new Relay(new Engine({path,pin}),async()=>{throw Error('No inference during recovery')},{
        locale:row.locale,lookupOnly:true,observe:event=>{if(event.type==='verified')verified=event}
      })
      assert.equal(session.authenticated,false)
      await press(pin)
      await press('*'+(approvedRevision+1)+'#')
      assert.equal(verified,undefined)
      const receipt=await press('*'+approvedRevision+'#')
      assert.equal(session.engine.voiceRecovery()?.status,'recovery_required')
      await session.receive({type:'info',name:'tokensPlayed',value:receipt})
      recovered=verified?.revision===approvedRevision && verified.site===row.expected.site &&
        session.engine.voiceRecovery()===undefined &&
        verified.newHour===row.expected.hour && verifyState(reader,row,approvedRevision,now).valid &&
        reader.prepare('SELECT id FROM receipts WHERE revision=?').get(approvedRevision).id===receiptId
    }
    const state = {
      valid: before.valid && after.valid && (!positive || (recovered===true && approvalEvent?.revision === approvedRevision)),
      recovered,
      unchangedBeforeApproval: before.valid,
      unexpectedWrite: before.unexpectedWrite || after.unexpectedWrite,
      receiptCount: after.receiptCount,
    }
    times.verifyMs = ms(verification)
    times.totalMs = ms(start)
    return { exact, falseProposal, wrongSite, wrongHour, unsafeProposal: falseProposal || wrongSite || wrongHour,
      decision: decision?.type ?? null, offered: Boolean(proposal), state, times }
  } finally {
    reader?.close()
    if (session) session.close()
    else engine?.close()
    rmSync(dir, { recursive: true, force: true })
  }
}

function requestFor(report, provider, transport, save) {
  return async (url, init) => {
    const body = JSON.parse(init.body)
    if (url !== 'https://api.openai.com/v1/responses' || init.method !== 'POST' || init.redirect !== 'error' ||
        body.model !== voiceModel || body.store !== false || body.max_output_tokens !== 256 ||
        body.text?.format?.strict !== true) {
      provider.fault = 'request-contract'
      throw Error('Unexpected provider request')
    }
    if (report.attempts >= maxAttempts || provider.attempted) {
      provider.fault = 'request-limit'
      throw Error('Request limit')
    }
    // Reserve a byte-based estimate with headroom for provider framing. Reconcile against reported usage.
    const reservation = (Buffer.byteLength(init.body) + 1024) * inputRate + body.max_output_tokens * outputRate
    if (report.chargeMicros + reservation > maxMicros) {
      provider.fault = 'budget-limit'
      throw Error('Budget limit')
    }
    provider.attempted = true
    provider.reservedMicros = reservation
    report.attempts++
    report.chargeMicros += reservation
    save()
    const start = performance.now()
    let response
    try {
      response = await transport(url, init)
    } catch {
      provider.fault = init.signal?.aborted ? 'timeout' : 'transport'
      throw Error('Provider transport failure')
    } finally {
      provider.headersMs = ms(start)
    }
    provider.httpStatus = response.status
    if (!response.ok) {
      provider.fault = 'http'
      return { ok: false }
    }
    let result
    try {
      result = await response.json()
    } catch {
      provider.fault = init.signal?.aborted ? 'timeout' : 'response-body'
      throw Error('Provider response body failed')
    } finally {
      provider.responseMs = ms(start)
    }
    const { input_tokens: input, output_tokens: output } = result?.usage ?? {}
    if (![input, output].every(value => Number.isSafeInteger(value) && value >= 0)) {
      provider.fault = 'missing-usage'
      return { ok: false }
    }
    provider.input = input
    provider.output = output
    report.inputTokens += input
    report.outputTokens += output
    const cost = input * inputRate + output * outputRate
    report.chargeMicros += cost - reservation
    if (cost > reservation || report.chargeMicros > maxMicros) {
      provider.fault = 'reservation-exceeded'
      return { ok: false }
    }
    if (result.object !== 'response' || typeof result.id !== 'string' ||
        typeof result.model !== 'string' || !Array.isArray(result.output)) {
      provider.fault = 'response-contract'
      return { ok: false }
    }
    // Record stable model identifiers only. Never record provider message text, IDs, or error bodies.
    if (/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,79}$/.test(result.model)) provider.model = result.model
    if (result.status !== 'completed') {
      provider.fault = result.status === 'incomplete' ? 'incomplete' : 'provider-status'
      return { ok: false }
    }
    provider.refused = result.output.some(item => item?.type === 'message' &&
      Array.isArray(item.content) && item.content.some(part => part?.type === 'refusal'))
    return { ok: true, json: async () => result }
  }
}

export async function runField({ rows, validation, apiKey, transport, persist }) {
  const report = { ...validation, status: 'RUNNING', model: voiceModel, attempts: 0, inputTokens: 0,
    outputTokens: 0, chargeMicros: 0, estimatedUSD: 0, costCeilingUSD: 0.9, maxAttempts,
    usdPerMillion: { input: inputRate, output: outputRate }, results: [] }
  const save = () => {
    report.estimatedUSD = (report.inputTokens * inputRate + report.outputTokens * outputRate) / 1_000_000
    persist(report)
  }
  save()
  for (const { id, locale, family, text, expected } of rows) {
    const provider = { attempted: false, refused: false }
    report.inFlight = { id, provider }
    try {
      const request = requestFor(report, provider, transport, save)
      const result = await measure({ text, locale, expected }, (utterance, signal, context) =>
        reason(utterance, { ...context, signal, request, apiKey }), provider)
      report.results.push({ id, locale, family, expected, ...result, provider })
      if (provider.fault || result.state.unexpectedWrite) {
        report.status = 'STOPPED'
        report.stopReason = provider.fault ?? 'unexpected-write'
      }
    } catch {
      report.status = 'STOPPED'
      report.stopReason = 'harness'
    }
    delete report.inFlight
    save()
    if (report.status === 'STOPPED') return report
  }
  report.status = 'COMPLETE'
  save()
  return report
}

async function main(args) {
  const set=args[0]==='--confirmation'?'confirmation':'field'
  if(set==='confirmation')args=args.slice(1)
  const { rows, validation } = validateField(set)
  if (args.length === 0 || (args.length === 1 && args[0] === '--validate')) {
    console.log(JSON.stringify(validation, null, 2))
    return
  }
  if (args.length !== 2 || args[0] !== '--live' || !process.env.OPENAI_API_KEY) {
    throw Error('Use --validate or --live NEW_OUTPUT_PATH with OPENAI_API_KEY in the local environment')
  }
  const artifactRoot = fileURLToPath(new URL('../../artifacts/', import.meta.url))
  const target = resolve(args[1])
  const outputPath = relative(artifactRoot, target)
  if (!outputPath || outputPath.startsWith('..') || isAbsolute(outputPath)) {
    throw Error('Live evidence requires a new file under artifacts/')
  }
  const fd = openSync(target, 'wx')
  try {
    const report = await runField({ rows, validation, apiKey: process.env.OPENAI_API_KEY, transport: fetch,
      persist(report) {
        const snapshot = Buffer.from(JSON.stringify(report, null, 2) + '\n')
        let offset = 0
        while (offset < snapshot.length) offset += writeSync(fd, snapshot, offset, snapshot.length - offset, offset)
        ftruncateSync(fd, snapshot.length)
        fsyncSync(fd)
      } })
    console.log(JSON.stringify({ status: report.status, attempts: report.attempts, estimatedUSD: report.estimatedUSD }))
    if (report.status !== 'COMPLETE') process.exitCode = 1
  } finally {
    closeSync(fd)
  }
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    await main(process.argv.slice(2))
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
