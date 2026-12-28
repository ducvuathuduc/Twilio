import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { join } from 'node:path'
import { buildShowcase } from './build.mjs'
import { workerSource, assetRoutes, buildHandler } from './worker.mjs'

const publicLine = process.env.YARDLINE_PUBLIC_LINE
  ? {number:process.env.YARDLINE_PUBLIC_LINE, until:process.env.YARDLINE_PUBLIC_UNTIL} : undefined
const liveSpeech=process.argv.includes('--live-speech')
const { files, headers } = await buildShowcase({publicLine,liveSpeech})
mkdirSync('artifacts', { recursive: true })
const directory = mkdtempSync(join('artifacts', 'yardline-'))
for (const [name, body] of Object.entries(files)) writeFileSync(join(directory, name), body)
const rules = Object.entries(headers).map(([name, value]) => '  ' + name + ': ' + value)
writeFileSync(join(directory, '_headers'), ['/*', ...rules, ''].join('\n'))
console.log('Static demo in ' + directory)

if (process.argv.includes('--worker')) {
  const output = directory + '.mjs'
  writeFileSync(output, workerSource({ files, headers }), { flag: 'wx' })
  console.log('Standalone demo module in ' + output)
}

if (!process.argv.includes('--build-only')) {
  // Only the local, in-memory preview may link to a separately started handset.
  // The static directory and hosted module above never contain the address.
  const port = Number(process.env.YARDLINE_HANDSET_PORT)
  if (Number.isInteger(port) && port > 1023 && port <= 65535) {
    const url = 'http://127.0.0.1:' + port + '/'
    files['assistants.html'] = files['assistants.html'].replace(
      '<a href="/handset" class="speak-link">Guided call</a>',
      '<a href="'+url+'" data-live="true" class="speak-link">Talk to assistant</a>')
    files['index.html'] = files['index.html'].replace(
      '<div class="actions">',
      '<div class="actions"><a class="button" href="'+url+'">Start live call</a>')
  }
  // Never serialize private management links into the worker or static directory.
  const manage = Number(process.env.YARDLINE_MANAGE_PORT)
  if (process.argv.includes('--manage') && Number.isInteger(manage) && manage>1023 && manage<=65535) {
    const base = 'http://127.0.0.1:'+manage+'/'
    files['index.html']=files['index.html']
      .replace('href="/assistants">Get started','href="'+base+'#assistants">Open studio')
      .replace('href="/desk">Desk','href="'+base+'#assistants">Studio')
      .replace('href="/businesses">Explore assistants','href="'+base+'#assistants">Build an assistant')
    const admin = '<a href="'+base+'#assistants">Business assistants</a><a href="'+base+'#numbers">Phone Numbers</a><a href="'+base+'#keys">API Keys</a>'
    for (const file of Object.keys(files).filter(file=>file.endsWith('.html'))) {
      files[file] = files[file].replaceAll('<a href="/squads"',admin+'<a href="'+base+'#squads"')
    }
  }
  const handler = buildHandler(assetRoutes(files),headers,false)
  const speech=liveSpeech ? (await import('../../src/web-speech.mjs')).createWebSpeech({
    path:'.samples/local-speech.sqlite',origin:'http://127.0.0.1:'+Number(process.argv[2]),
    apiKey:process.env.CARTESIA_API_KEY,openAIKey:process.env.OPENAI_API_KEY,until:Date.now()+3600000
  }):null
  const server = createServer(async (req, res) => {
    if(speech && req.url==='/speech-turn')return speech.handle(req,res)
    if (!['GET','HEAD'].includes(req.method)) return res.writeHead(404).end()
    const request = new Request('http://localhost'+req.url,{method:req.method,headers:req.headers.range?{range:req.headers.range}:{}})
    const response = handler.fetch(request)
    res.writeHead(response.status,Object.fromEntries(response.headers))
    res.end(Buffer.from(await response.arrayBuffer()))
  })
  const previewPort = process.argv.includes('--manage') ? Number(process.env.YARDLINE_STUDIO_PORT) :
    process.argv.includes('--studio') ? 0 : Number(process.argv[2] ?? 4173)
  server.listen(previewPort, '127.0.0.1', () => {
    console.log('Yardline at http://127.0.0.1:' + server.address().port)
  })
  for (const name of ['SIGINT','SIGTERM']) process.once(name,()=>server.close())
}
