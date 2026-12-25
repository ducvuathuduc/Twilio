import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { get } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createOperator } from '../../src/operator/server.mjs'

const loopback = '127.0.0.1'
const views = ['overview', 'orders', 'transactions', 'calls', 'audit']

function runScript(relativePath, cwd, args, overrides = {}) {
  const path = fileURLToPath(new URL(relativePath, import.meta.url))
  const env = process.platform === 'win32' ? { SystemRoot: process.env.SystemRoot } : {}
  return execFileSync(process.execPath, [path, ...args], {
    cwd, env: { ...env, ...overrides }, encoding: 'utf8', timeout: 10000, windowsHide: true,
  })
}

function readView(port, token, view) {
  return new Promise((resolve, reject) => {
    const request = get({
      hostname: loopback, port, path: '/api/' + view, agent: false,
      headers: { Authorization: 'Bearer ' + token },
    }, async response => {
      try {
        let body = ''
        for await (const chunk of response.setEncoding('utf8')) body += chunk
        if (response.statusCode !== 200) throw Error('Sample console returned HTTP ' + response.statusCode)
        resolve(JSON.parse(body))
      } catch (error) {
        reject(error)
      }
    })
    request.setTimeout(5000, () => request.destroy(Error('Sample console did not respond')))
    request.on('error', reject)
  })
}

function recordSampleSessions(server, frames) {
  const [draft, , replace, commit, recover] = frames
  const first = randomBytes(12).toString('hex')
  const second = randomBytes(12).toString('hex')
  const west = { site: 'West', revision: draft.revision, oldHour: draft.west[0], newHour: 12 }
  const east = { site: 'East', revision: replace.revision, oldHour: replace.east[0], newHour: commit.east[0] }
  const record = (callId, type, fields = {}) => {
    if (!server.record({ callId, type, locale: 'en-US', ...fields })) {
      throw Error('Could not record sample session event ' + type)
    }
  }

  // These markers illustrate the offline replay. The operator reads the actual receipt from SQLite.
  record(first, 'connected')
  record(first, 'authenticated')
  record(first, 'awaiting_approval', west)
  record(first, 'invalidated', { ...west, reason: 'interrupt' })
  record(first, 'turn', { reason: 'correction' })
  record(first, 'awaiting_approval', east)
  record(first, 'approved', east)
  record(first, 'committed', east)
  record(first, 'disconnected')
  record(second, 'connected')
  record(second, 'authenticated')
  record(second, 'receipt_playback_ack', { site: 'East', revision: recover.revision })
  record(second, 'ended')
}

export async function makeSample() {
  const cwd = mkdtempSync(join(tmpdir(), 'pourshift-showcase-'))
  try {
    runScript('../replay/build.mjs', cwd, [])
    const sampleDirectory = join(cwd, '.samples')
    const id = readFileSync(join(sampleDirectory, 'latest'), 'utf8')
    if (!/^[0-9a-f-]{36}$/.test(id)) throw Error('Missing generated sample reference')

    const path = join(sampleDirectory, id + '.sqlite')
    const frames = JSON.parse(readFileSync(join(sampleDirectory, id + '.json'), 'utf8'))
    const replay = readFileSync(join(cwd, 'artifacts', 'pourshift-review.html'), 'utf8')
    const ledger = runScript('../../src/inspect.mjs', cwd, ['--html'], { LEDGER_PATH: path })
    const token = randomBytes(24).toString('hex')
    const server = createOperator({ path, token })
    recordSampleSessions(server, frames)
    server.listen(0)
    await once(server, 'listening')
    try {
      const { port } = server.address()
      const snapshot = {}
      for (const view of views) snapshot[view] = await readView(port, token, view)
      return { snapshot, replay, ledger }
    } finally {
      await new Promise(resolve => server.close(resolve))
    }
  } finally {
    rmSync(cwd, { recursive: true, force: true })
  }
}
