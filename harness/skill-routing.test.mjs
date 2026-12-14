import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFileSync, readdirSync } from 'node:fs'
import { test } from 'node:test'

const root = new URL('../', import.meta.url)
const skillRoot = new URL('.agents/skills/', root)
const parse = folder => {
  const source = readFileSync(new URL(folder + '/SKILL.md', skillRoot), 'utf8')
  const match = /^---\r?\nname: ([^\r\n]+)\r?\ndescription: ([^\r\n]+)\r?\n---\r?\n/.exec(source)
  assert.ok(match, 'Name and description must be in the discoverable frontmatter')
  assert.equal(match[1], folder)
  for (const label of ['Precondition', 'Workflow', 'References', 'Verification', 'Failure handling', 'Non-goals']) {
    assert.ok(source.includes('**' + label + '**'), label)
  }
  return match[2]
}

// A deterministic check of the described subject and exclusions, not real model routing.
const examples = [
  ['repository-maintenance', /repository migration/, /business logic/, 'Move an obsolete specification and validate links', 'Implement a new order constraint'],
  ['research', /source-backed/, /operational incidents/, 'Verify documentation for a claimed feature', 'Repair a dropped relay session'],
  ['architecture-review', /component boundaries/, /live incidents/, 'Compare adding a second persistence component', 'Diagnose an active WSS failure'],
  ['voice-debugging', /voice incident/, /direct release approval/, 'Diagnose a DTMF event missing from Relay', 'Approve a release candidate'],
  ['transaction-testing', /write safety/, /microphone quality/, 'Reproduce stale approval after revision change', 'Compare background microphone hiss'],
  ['benchmark-execution', /benchmarks and ablations/, /ordinary unit-test/, 'Compare B+ and VTE on a locked fixture', 'Run one unit test for a tiny edit'],
  ['security-review', /defensive review/, /third-party probing/, 'Review owned signed endpoints for missing authorization', 'Probe an unrelated internet-hosted service'],
  ['release-verification', /specific PourShift release/, /Skip deployment/, 'Check release PiT evidence and judgment access', 'Deploy an arbitrary new environment']
]

test('local skill metadata has a positive subject and a clear negative boundary for each task', t => {
  assert.deepEqual(readdirSync(skillRoot).sort(), examples.map(([name]) => 'pourshift-' + name).sort())
  for (const [name, include, exclude, supported, unsupported] of examples) {
    const description = parse('pourshift-' + name)
    const [positive, negative] = description.split('Skip ')
    assert.match(positive, include, supported)
    assert.match('Skip ' + negative, exclude, unsupported)
    t.diagnostic(`${name}: route “${supported}”; exclude “${unsupported}”`)
  }
})

test('SessionStart uses one supported command and only returns static orientation', () => {
  const { hooks } = JSON.parse(readFileSync(new URL('.codex/hooks.json', root)))
  assert.deepEqual(Object.keys(hooks), ['SessionStart'])
  assert.equal(hooks.SessionStart.length, 1)
  assert.equal(hooks.SessionStart[0].hooks.length, 1)
  const [{ matcher, hooks: [hook] }] = hooks.SessionStart
  assert.deepEqual(Object.keys(hook).sort(), ['command', 'timeout', 'type'])
  assert.equal(hook.type, 'command')
  const matches = new RegExp(matcher)
  for (const source of ['startup', 'resume', 'compact']) assert.ok(matches.test(source))
  for (const source of ['stop', 'fork', 'clear']) assert.ok(!matches.test(source))
  assert.equal(hook.timeout, 5)
  const staticCommand = /^node -e "(console\.log\('[A-Za-z0-9. :\/_-]+'\))"$/.exec(hook.command)
  assert.ok(staticCommand, 'SessionStart may only print the static project orientation')
  const result = spawnSync(process.execPath, ['-e', staticCommand[1]], {
    encoding: 'utf8', input: '{}', timeout: hook.timeout * 1000
  })
  assert.equal(result.status, 0)
  assert.match(result.stdout, /AGENTS\.md and docs\/index\.md/)
  assert.equal(result.stderr, '')
})
