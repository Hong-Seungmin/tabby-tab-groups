;(async () => {
  const targets = await (await fetch(`http://127.0.0.1:${process.env.TABBY_CDP_PORT || 9334}/json`)).json()
  const ws = new WebSocket(targets.find(t => t.type === 'page').webSocketDebuggerUrl)
  await new Promise(r => ws.onopen = r)
  ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id === 1) { require('fs').writeFileSync(process.argv[2], Buffer.from(d.result.data, 'base64')); process.exit(0) } }
  ws.send(JSON.stringify({ id: 1, method: 'Page.captureScreenshot', params: { format: 'png' } }))
})()
