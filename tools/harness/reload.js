// reloads the page and prints console errors / session-sets lines for N seconds
;(async () => {
  const secs = +(process.argv[2] || 8), filter = process.argv[3] ? new RegExp(process.argv[3], 'i') : /session-sets|error|exception|fail/i
  const targets = await (await fetch(`http://127.0.0.1:${process.env.TABBY_CDP_PORT || 9334}/json`)).json()
  const ws = new WebSocket(targets.find(t => t.type === 'page').webSocketDebuggerUrl)
  await new Promise(r => ws.onopen = r)
  let id = 0
  const send = (method, params) => ws.send(JSON.stringify({ id: ++id, method, params }))
  ws.onmessage = m => {
    const d = JSON.parse(m.data)
    if (d.method === 'Runtime.consoleAPICalled') {
      const text = d.params.args.map(a => a.value ?? a.description ?? JSON.stringify(a.preview?.properties?.map(p => p.name + '=' + p.value) ?? a.type)).join(' ')
      if (filter.test(text) || d.params.type === 'error') console.log(`[${d.params.type}]`, text.slice(0, 600))
    } else if (d.method === 'Runtime.exceptionThrown') {
      console.log('[exception]', (d.params.exceptionDetails.exception?.description ?? d.params.exceptionDetails.text).slice(0, 800))
    }
  }
  send('Runtime.enable'); send('Page.enable')
  if (process.argv[4] !== 'noreload') send('Page.reload', { ignoreCache: true })
  setTimeout(() => { ws.close(); process.exit(0) }, secs * 1000)
})()
