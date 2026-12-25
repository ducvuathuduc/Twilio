import { test } from 'node:test'
import assert from 'node:assert/strict'
import { workerSource, buildHandler, assetRoutes } from '../harness/showcase/worker.mjs'

const files = {
  'index.html':'<title>Sample</title><script>void 0</script>',
  'sample.m4a':Buffer.from('abcdefghijklmnop')
}
const headers = {
  'Content-Security-Policy':"default-src 'none'; script-src 'self'; media-src 'self'; frame-ancestors 'none'",
  'Permissions-Policy':'microphone=(), camera=(), geolocation=()'
}

for (const hosted of [false,true]) {
  test((hosted?'Hosted':'Local') + ' demo serves seekable audio and rejects invalid ranges and private routes', async () => {
    const module = workerSource({files,headers})
    const handler = hosted ? (await import('data:text/javascript;base64,' + Buffer.from(module).toString('base64'))).default
      : buildHandler(assetRoutes(files), headers, false)
    const get = (path, options) => handler.fetch(new Request('https://demo.invalid'+path, options))
    const audio = '/sample.m4a'
    for (const [range,expected,window] of [
      ['0-2','abc','0-2'],['-3','nop','13-15'],['9-','jklmnop','9-15'],['13-100','nop','13-15']
    ]) {
      const r = get(audio,{headers:{Range:'bytes='+range}})
      assert.equal(r.status,206)
      assert.equal(r.headers.get('content-range'),'bytes '+window+'/16')
      assert.equal(r.headers.get('content-type'),'audio/mp4')
      assert.equal(await r.text(),expected)
    }
    for (const range of ['-0','16-19','2-1','-','0-1,3-4','abc']) {
      assert.equal(get(audio,{headers:{Range:'bytes='+range}}).status,416)
    }
    assert.equal(await get(audio,{method:'HEAD'}).text(),'')
    assert.equal(await get(audio).text(),'abcdefghijklmnop')
    for (const path of ['/api/overview','/voice','/app.mjs','/phone.mjs','/.env.local']) assert.equal(get(path).status,404)
    assert.equal(get('/',{method:'POST'}).status,404)
    const page = get('/')
    assert.equal(page.headers.get('permissions-policy'),headers['Permissions-Policy'])
    if (hosted) {
      const nonce = page.headers.get('content-security-policy').match(/'nonce-([^']+)'/)[1]
      assert.ok((await page.text()).includes('nonce="'+nonce+'"'))
      assert.ok(!get('/').headers.get('content-security-policy').includes(nonce))
    }
  })
}
