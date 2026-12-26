import {caseIndustries} from './cases.mjs'
import {isKnowledgeLocale} from '../../src/knowledge-session.mjs'
import {configuration} from '../../src/assistant-profile.mjs'
import { randomUUID } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { englishVoices } from '../../src/voice-catalog.mjs'
import { examples } from './examples.mjs'

const voices = Object.keys(englishVoices)
const profileLimit = 32
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

function failure(code) {
  return Object.assign(new Error(code), { code })
}

function exactKeys(value, fields) {
  return value && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).length === fields.length && fields.every(field => Object.hasOwn(value, field))
}

function validId(value) {
  return typeof value === 'string' && uuid.test(value)
}

function savedConfiguration(raw) {
  try {
    return configuration(JSON.parse(raw))
  } catch (error) {
    if (error instanceof SyntaxError || error?.code === 'invalid_configuration') return null
    throw error
  }
}

export function createAssistantStore(path,{seed=true}={}) {
  if (typeof path !== 'string' || !path) throw failure('invalid_configuration')
  let database
  try {
    database = new DatabaseSync(path, { allowExtension: false, timeout: 150 })
  } catch {
    throw failure('store_unavailable')
  }

  function transaction(mode, operation) {
    let begun = false
    try {
      database.exec(mode === 'write' ? 'BEGIN IMMEDIATE' : 'BEGIN')
      begun = true
      const result = operation()
      database.exec('COMMIT')
      return result
    } catch (error) {
      if (begun) database.exec('ROLLBACK')
      if (error?.code === 'ERR_SQLITE_ERROR') {
        const status = error.errcode & 0xff
        throw failure(status === 5 || status === 6 ? 'store_busy' : 'store_unavailable')
      }
      throw error
    }
  }

  try {
    transaction('write', () => {
      database.exec(`CREATE TABLE IF NOT EXISTS assistant_launch (id TEXT, revision INTEGER, locale TEXT NOT NULL, industry TEXT NOT NULL, PRIMARY KEY(id,revision)) STRICT;
      CREATE TABLE IF NOT EXISTS assistant_runs (
        run INTEGER PRIMARY KEY, profile TEXT NOT NULL, report TEXT NOT NULL
      ) STRICT;
      CREATE INDEX IF NOT EXISTS runs_by_profile ON assistant_runs(profile,run);`)
      // Initial creation and example insertion share one transaction across concurrent starts.
      const initialized = database.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='assistant_versions'").get()
      if (initialized) return
      database.exec(`
        CREATE TABLE assistant_versions (
          id TEXT NOT NULL,
          revision INTEGER NOT NULL CHECK (revision > 0),
          configuration TEXT NOT NULL,
          PRIMARY KEY (id, revision)
        ) STRICT, WITHOUT ROWID
      `)
      const insert = database.prepare('INSERT INTO assistant_versions (id, revision, configuration) VALUES (?, 1, ?)')
      if (seed) for (const example of examples) insert.run(randomUUID(), JSON.stringify(configuration(example)))
    })
  } catch (error) {
    database.close()
    throw error
  }

  const latest = database.prepare(`
    SELECT versions.id, versions.revision, versions.configuration
    FROM assistant_versions AS versions
    JOIN (SELECT id, MAX(revision) AS revision FROM assistant_versions GROUP BY id) AS heads
      USING (id, revision)
  `)
  const one = database.prepare('SELECT id, revision, configuration FROM assistant_versions WHERE id=? ORDER BY revision DESC LIMIT 1')
  const revisionList = database.prepare('SELECT revision FROM assistant_versions WHERE id=? ORDER BY revision DESC')
  const historic = database.prepare('SELECT configuration FROM assistant_versions WHERE id=? AND revision=?')
  const insert = database.prepare('INSERT INTO assistant_versions (id, revision, configuration) VALUES (?, ?, ?)')
  const count = database.prepare('SELECT COUNT(DISTINCT id) AS total FROM assistant_versions')
  const appendRun = database.prepare('INSERT INTO assistant_runs (profile,report) VALUES (?,?)')
  const recentRuns = database.prepare('SELECT run,report FROM assistant_runs WHERE profile=? ORDER BY run DESC LIMIT 20')
  const trimRuns = database.prepare(`DELETE FROM assistant_runs WHERE profile=? AND run NOT IN
    (SELECT run FROM assistant_runs WHERE profile=? ORDER BY run DESC LIMIT 20)`)

  function unpack(row) {
    const config = savedConfiguration(row.configuration)
    if (!config) return null
    return { id: row.id, ...config, revision: row.revision, history: revisionList.all(row.id).map(item => item.revision) }
  }

  const readSettings=database.prepare('SELECT locale, industry FROM assistant_launch WHERE id=? AND revision=?')
  const storeSettings=database.prepare('INSERT INTO assistant_launch VALUES(?,?,?,?)')

  function snapshot() {
    const profiles = latest.all()
    const items = profiles.map(unpack).filter(Boolean)
      .sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id))
    const unavailable = profiles.length - items.length
    const settings={}
    for(const item of items){
      const prefs=readSettings.get(item.id,item.revision)
      if(prefs)settings[item.id]={...prefs}
    }
    return {voices:voices.slice(),items,...(Object.keys(settings).length?{settings}:{}),...(unavailable?{unavailable}:{})}
  }

  function current(id, revision) {
    const source = one.get(id)
    if (!source) throw failure('assistant_not_found')
    if (source.revision !== revision) throw failure('stale_revision')
    return source
  }

  function append(id, revision, value, settings) {
    if(settings)storeSettings.run(id,revision,settings.locale,settings.industry)
    insert.run(id, revision, value)
    return { ...snapshot(), selected: id }
  }

  return {
    list: () => transaction('read', snapshot),
    version(id,revision) {
      if (!validId(id) || !Number.isSafeInteger(revision) || revision<1) return null
      const row = historic.get(id,revision)
      const config = row && savedConfiguration(row.configuration)
      return config ? {id,revision,...config} : null
    },
    latestRuns(id) {
      if (!validId(id) || !one.get(id)) throw failure('assistant_not_found')
      return recentRuns.all(id).map(row=>({run:row.run,...JSON.parse(row.report)}))
    },
    recordRun(id,report) {
      return transaction('write',()=>{
        if (!validId(id) || !one.get(id)) throw failure('assistant_not_found')
        const {lastInsertRowid}=appendRun.run(id,JSON.stringify(report))
        trimRuns.run(id,id)
        return {run:lastInsertRowid,...report}
      })
    },
    get(id) {
      if (!validId(id)) return null
      return transaction('read', () => {
        const head = one.get(id)
        return head ? unpack(head) : null
      })
    },
    save(input) {
      const hasId = Boolean(input && Object.hasOwn(input, 'id'))
      const fields = ['revision', 'name', 'voice', 'greeting', 'fallback', 'entries']
      if (hasId) fields.push('id')
      if (input && Object.hasOwn(input,'settings')){
        fields.push('settings')
        if(!exactKeys(input.settings,['locale','industry']) || !isKnowledgeLocale(input.settings.locale) ||
          !caseIndustries.includes(input.settings.industry))throw failure('invalid_configuration')
      }
      if (!exactKeys(input, fields) || !Number.isSafeInteger(input.revision) ||
          (hasId ? !validId(input.id) || input.revision <= 0 : input.revision !== 0)) throw failure('invalid_configuration')
      const payload = JSON.stringify(configuration(input))
      return transaction('write', () => {
        if (hasId) {
          current(input.id, input.revision)
          return append(input.id,input.revision+1,payload,input.settings??readSettings.get(input.id,input.revision))
        }
        if (count.get().total >= profileLimit) throw failure('profile_limit')
        return append(randomUUID(),1,payload,input.settings)
      })
    },
    restore(input) {
      if (!exactKeys(input, ['id', 'revision', 'target']) || !validId(input.id) ||
          !Number.isSafeInteger(input.revision) || input.revision <= 0 ||
          !Number.isSafeInteger(input.target) || input.target <= 0) throw failure('invalid_configuration')
      return transaction('write', () => {
        current(input.id, input.revision)
        const source = historic.get(input.id, input.target)
        if (!source) throw failure('revision_not_found')
        if (!savedConfiguration(source.configuration)) throw failure('invalid_configuration')
        return append(input.id,input.revision+1,source.configuration,readSettings.get(input.id,input.target))
      })
    },
    close() {
      if (database.isOpen) database.close()
    }
  }
}
