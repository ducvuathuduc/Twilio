import { readFileSync, readdirSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'

const root = fileURLToPath(new URL('../', import.meta.url))
const ignoredDirectories = new Set(['.git', 'node_modules', '.samples', 'artifacts', 'coverage'])
const textFile = /\.(?:md|m?js|cjs|ts|json|jsonl|ya?ml|toml|txt|ps1|sh|html|ini|cfg|conf|csv)$/i
const blockedPatterns = [
  ['AWS access key ID', /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/],
  ['AWS secret assignment', /(?:AWS_SECRET_ACCESS_KEY|AWS_SESSION_TOKEN)["']?\s*[:=]\s*["']?[A-Za-z0-9+/=]{20,}/i],
  ['private key', /-----BEGIN (?:[A-Z0-9 ]+ )?PRIVATE KEY-----/],
  ['OpenAI key', /\bsk-(?:proj-|svcacct-)?[A-Za-z0-9_-]{20,}\b/],
  ['Cartesia key', /\bsk_car_[A-Za-z0-9_-]{15,}/],
  ['GitHub token', /\b(?:gh[pousr]_[A-Za-z0-9]{24,}|github_pat_[A-Za-z0-9_]{24,})\b/],
  ['credential assignment', /(?:OPENAI_API_KEY|CARTESIA_API_KEY|TWILIO_AUTH_TOKEN)["']?\s*[:=]\s*["']?(?:[a-f0-9]{32}|sk-[A-Za-z0-9_-]{20,})(?![A-Za-z0-9])/i],
  ['demo PIN assignment', /DEMO_PIN["']?\s*[:=]\s*["']?\d{6}(?!\d)/i]
]
const syntheticPinFiles = new Set(['benchmarks/load/gateway.mjs', 'tests/gateway.test.mjs'])

export function scanSecrets(directory) {
  const findings = []
  function walk(path) {
    for (const entry of readdirSync(path, { withFileTypes: true })) {
      const fullPath = join(path, entry.name)
      if (entry.isDirectory() && !ignoredDirectories.has(entry.name)) walk(fullPath)
      if (!entry.isFile()) continue

      const file = relative(directory, fullPath).replaceAll('\\', '/')
      if (/^\.env(?:\.|$)/i.test(entry.name) && entry.name !== '.env.example') {
        // check-ignore returns success only for an ignored, untracked file.
        if (file === '.env.local' && spawnSync('git', ['check-ignore', '--quiet', '--', file],
          { cwd:directory, stdio:'ignore' }).status === 0) continue
        findings.push({ file, line: 1, kind: 'environment file' })
        continue
      }
      if (!textFile.test(entry.name) && entry.name !== '.env.example') continue

      const lines = readFileSync(fullPath, 'utf8').split(/\r?\n/)
      lines.forEach((line, index) => {
        if (entry.name === '.env.example' && !/^\s*(?:#.*|[A-Z_][A-Z_0-9]*=|PORT=8080|STOP_CALLS=1)?\s*$/.test(line)) {
          findings.push({file, line:index+1, kind:'unexpected value in environment template'})
        }
        for (const [kind, pattern] of blockedPatterns) {
          if (!pattern.test(line)) continue
          const syntheticPin = kind === 'demo PIN assignment' && syntheticPinFiles.has(file) &&
            /TWILIO_AUTH_TOKEN:\s*randomBytes\(20\)\.toString\('hex'\),\s*DEMO_PIN:/.test(line)
          if (!syntheticPin) findings.push({ file, line: index + 1, kind })
        }
      })
    }
  }
  walk(directory)
  return findings
}

const required = [
  'release-identity', 'live-model-and-audio', 'twilio-pstn', 'persistent-deploy',
  'security-review', 'spend-and-approval', 'judge-access', 'submission-assets'
]

export function checkRelease(evidence) {
  if (!evidence || typeof evidence !== 'object' || Array.isArray(evidence)) return [...required]
  const unreviewed = required.filter(key => {
    const item = evidence[key]
    return item?.status !== 'PASS' || !item.artifact?.trim?.() || !item.reviewer?.trim?.()
  })
  return [...unreviewed, ...Object.keys(evidence).filter(key => !required.includes(key))]
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [mode, path] = process.argv.slice(2)
  try {
    if (mode === 'secrets' && path === undefined) {
      const findings = scanSecrets(root)
      for (const { file, line, kind } of findings) console.error(`${file}:${line} [${kind}]`)
      if (findings.length) process.exitCode = 1
      else console.log('PASS: no selected secret indicators in scanned workspace text.')
    } else if (mode === 'release') {
      const file = path ?? new URL('./release-evidence.json', import.meta.url)
      const blocked = checkRelease(JSON.parse(readFileSync(file, 'utf8')))
      for (const key of blocked) {
        console.error(required.includes(key)
          ? `BLOCKED: ${key} requires reviewed release evidence.`
          : 'BLOCKED: unrecognized release evidence field.')
      }
      if (blocked.length) process.exitCode = 1
      else console.log('PASS: required release attestations recorded; artifact review is manual.')
    } else {
      console.error('Usage: node harness/gates.mjs secrets | release [reviewed-evidence.json]')
      process.exitCode = 2
    }
  } catch {
    console.error('Gate could not read the expected inputs. Check file access and JSON format.')
    process.exitCode = 2
  }
}
