// 렌더러가 멈췄을 때 디버거로 일시 정지시켜 실행 중인 위치(콜 스택)를 출력한다
;(async () => {
  const targets = await (await fetch(`http://127.0.0.1:${process.env.TABBY_CDP_PORT || 9334}/json`)).json()
  const ws = new WebSocket(targets.find(t => t.type === 'page').webSocketDebuggerUrl)
  await new Promise(r => ws.onopen = r)
  let id = 0
  const send = (method, params) => ws.send(JSON.stringify({ id: ++id, method, params }))
  ws.onmessage = m => {
    const d = JSON.parse(m.data)
    if (d.method === 'Debugger.paused') {
      for (const f of d.params.callFrames.slice(0, 15)) {
        console.log(f.functionName || '(anon)', f.url.split('/').slice(-2).join('/'), f.location.lineNumber + 1)
      }
      send('Debugger.resume'); setTimeout(() => process.exit(0), 300)
    }
  }
  send('Debugger.enable')
  setTimeout(() => send('Debugger.pause'), 500)
  setTimeout(() => { console.log('timeout'); process.exit(1) }, 15000)
})()
