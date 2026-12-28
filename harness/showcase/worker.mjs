// This handler serves a closed asset map, shared by local preview and Sites.
const mediaTypes = {
  woff2:'font/woff2', txt:'text/plain; charset=utf-8',
  html:'text/html; charset=utf-8', css:'text/css; charset=utf-8', mjs:'text/javascript; charset=utf-8',
  webp:'image/webp', m4a:'audio/mp4', svg:'image/svg+xml', json:'application/json'
}

export function assetRoutes(files) {
  return Object.entries(files).map(([name,asset]) => {
    const type = mediaTypes[name.split('.').at(-1)]
    if (!type) throw Error('Unsupported demo asset ' + name)
    const path = name === 'index.html' ? '/' : '/' + name.replace(/\.html$/, '')
    const binary = Buffer.isBuffer(asset)
    const body = binary ? asset.toString('base64') : asset
    return [path,{type,body,binary}]
  })
}

export function buildHandler(entries,security,hosted) {
  const files = new Map(entries)
  return {
    fetch(request) {
      const asset = files.get(new URL(request.url).pathname)
      if (!asset || !['GET','HEAD'].includes(request.method)) return new Response(null,{status:404,headers:security})
      const headers = new Headers(security)
      if(files.has('/live-recorder.mjs') && ['/','/assistants'].includes(new URL(request.url).pathname)){
        headers.set('Permissions-Policy','microphone=(self), camera=(), geolocation=()')
        headers.set('Content-Security-Policy',security['Content-Security-Policy']+"; connect-src 'self'")
      }
      headers.set('Content-Type',asset.type)
      let body = asset.body
      if (hosted && asset.type.startsWith('text/html')) {
        const nonce = crypto.randomUUID()
        const policy = security['Content-Security-Policy'].replace("script-src 'self'", "script-src 'self' 'nonce-" + nonce + "'")
        headers.set('Content-Security-Policy',policy + "; frame-src 'self'; connect-src 'self'")
        body = body.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/ig,'')
          .replaceAll('<script>', '<script nonce="' + nonce + '">')
      }
      let status = 200
      if (asset.binary) {
        if(typeof body==='string'){
          const decoded=atob(body)
          body=new Uint8Array(decoded.length)
          for(let i=0;i<decoded.length;i++)body[i]=decoded.charCodeAt(i)
          asset.body=body
        }
        const size = body.byteLength
        const range = request.headers.get('range')
        headers.set('Accept-Ranges','bytes')
        if (range && request.method === 'GET') {
          const pair = /^bytes=(\d*)-(\d*)$/.exec(range)
          const start = pair?.[1] ? Number(pair[1]) : Math.max(0,size-Number(pair?.[2]))
          const end = pair?.[1] && pair[2] ? Math.min(size-1,Number(pair[2])) : size-1
          if (!pair || (!pair[1] && !pair[2]) || !Number.isSafeInteger(start) || start > end) {
            headers.set('Content-Range','bytes */'+size)
            return new Response(null,{status:416,headers})
          }
          status = 206
          headers.set('Content-Range','bytes '+start+'-'+end+'/'+size)
          body = body.subarray(start,end+1)
        }
        headers.set('Content-Length',String(body.byteLength))
      }
      return new Response(request.method==='HEAD'?null:body,{status,headers})
    }
  }
}

export function workerSource({files,headers}) {
  return 'export default (' + buildHandler.toString() + ')(' + JSON.stringify(assetRoutes(files)) +
    ',' + JSON.stringify(headers) + ',true)\n'
}
