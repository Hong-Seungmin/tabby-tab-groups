// usage: node cdp.js <file-with-js-expression | -e expr>
const fs = require('fs')
const expr = process.argv[2] === '-e' ? process.argv[3] : fs.readFileSync(process.argv[2], 'utf8')
;(async () => {
  const targets = await (await fetch(`http://127.0.0.1:${process.env.TABBY_CDP_PORT || 9334}/json`)).json()
  const page = targets.find(t => t.type === 'page')
  const ws = new WebSocket(page.webSocketDebuggerUrl)
  await new Promise(r => ws.onopen = r)
  let id = 0; const pending = {}
  ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id && pending[d.id]) { pending[d.id](d); delete pending[d.id] } }
  const send = (method, params) => new Promise(r => { const i = ++id; pending[i] = r; ws.send(JSON.stringify({ id: i, method, params })) })
  const res = await send('Runtime.evaluate', { expression: `(async () => { ${expr} })()`, awaitPromise: true, returnByValue: true })
  if (res.result?.exceptionDetails) console.log('EXCEPTION', JSON.stringify(res.result.exceptionDetails, null, 1).slice(0, 1500))
  else console.log(JSON.stringify(res.result?.result?.value, null, 1))
  ws.close(); process.exit(0)
})()
