// 실제 입력으로 분할 pane을 탭바로 끌어낸다: Ctrl+Shift(pane 재배치)를 누른 채 pane 라벨을 탭바 끝으로 끈다.
// 사용: node ui.js scenarios/repro-pane-out-ssh.js && node pane-drag.js  (회귀 시나리오 13)
;(async () => {
  const targets = await (await fetch(`http://127.0.0.1:${process.env.TABBY_CDP_PORT || 9334}/json`)).json()
  const ws = new WebSocket(targets.find(t => t.type === 'page').webSocketDebuggerUrl)
  await new Promise(r => ws.onopen = r)
  let id = 0; const pending = {}
  ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id && pending[d.id]) { pending[d.id](d); delete pending[d.id] } }
  const send = (method, params) => new Promise(r => { const i = ++id; pending[i] = r; ws.send(JSON.stringify({ id: i, method, params })) })
  const ev = async expr => (await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true })).result?.result?.value
  const sleep = ms => new Promise(r => setTimeout(r, ms))
  const CTRL = 2, SHIFT = 8
  // 분할한 탭(첫 탭)을 활성화한다
  await ev("(async () => { const s=window.__tabkit; const t=s.app.tabs.find(x => x.getAllTabs && x.getAllTabs().length > 1); s.zone.run(() => s.app.selectTab(t)); document.body.click(); await new Promise(r=>setTimeout(r,800)); return 1 })()")
  await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Control', code: 'ControlLeft', windowsVirtualKeyCode: 17, modifiers: CTRL })
  await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Shift', code: 'ShiftLeft', windowsVirtualKeyCode: 16, modifiers: CTRL | SHIFT })
  await sleep(600)
  const labels = await ev("[...document.querySelectorAll('split-tab-pane-label')].map(l => { const b = l.getBoundingClientRect(); return { x: b.x + b.width/2, y: b.y + b.height/2, w: b.width, active: l.classList.contains('active') } })")
  console.log('pane labels:', JSON.stringify(labels))
  const visible = (labels || []).filter(l => l.x > 0 && l.y > 0)
  const src = visible[visible.length - 1]
  // 놓을 곳: PANE_DEST=end(기본) | label(그룹 이름표 위) | mid(그룹 탭 사이) | b-mid(그룹 B 탭 사이) | first(첫 탭 위)
  const where = process.env.PANE_DEST || 'end'
  const dest = await ev(`(() => { const hs = document.querySelectorAll('app-root .tabs > tab-header'); const lb = document.querySelector('#tabkit-overlay .tk-label'); const pick = { end: () => { const b = hs[hs.length - 1].getBoundingClientRect(); return { x: b.right - 10, y: b.y + b.height/2 } }, label: () => { const b = lb.getBoundingClientRect(); return { x: b.x + b.width/2, y: b.y + b.height/2 } }, mid: () => { const b = hs[1].getBoundingClientRect(); return { x: b.left + 3, y: b.y + b.height/2 } }, 'b-mid': () => { const s=window.__tabkit; const i=s.app.tabs.findIndex(t => s.groupOf(t)?.name === 'B'); const b = hs[i + 1].getBoundingClientRect(); return { x: b.left + 3, y: b.y + b.height/2 } }, first: () => { const b = hs[0].getBoundingClientRect(); return { x: b.left + b.width/2, y: b.y + b.height/2 } } }; return pick['${where}']() })()`)
  if (process.env.PANE_X) dest.x = +process.env.PANE_X
  console.log('dest:', where, JSON.stringify(dest))
  if (!src) { console.log('NO PANE LABEL'); process.exit(1) }
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: src.x, y: src.y, modifiers: CTRL | SHIFT })
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: src.x, y: src.y, button: 'left', clickCount: 1, modifiers: CTRL | SHIFT })
  for (let i = 1; i <= 20; i++) {
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: src.x + (dest.x - src.x) * i / 20, y: src.y + (dest.y - src.y) * i / 20, button: 'left', buttons: 1, modifiers: CTRL | SHIFT })
    await sleep(50)
  }
  for (let i = 0; i < 6; i++) { await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: dest.x + (i % 2 ? 6 : -6), y: dest.y, button: 'left', buttons: 1, modifiers: CTRL | SHIFT }); await sleep(60) }
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: dest.x, y: dest.y, button: 'left', buttons: 1, modifiers: CTRL | SHIFT })
  await sleep(300)
  console.log('releasing at tab bar')
  const t0 = Date.now()
  const rel = send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: dest.x, y: dest.y, button: 'left', clickCount: 1, modifiers: CTRL | SHIFT })
  const r = await Promise.race([rel.then(() => 'released'), sleep(15000).then(() => 'TIMEOUT')])
  console.log('mouseReleased:', r, Date.now() - t0, 'ms')
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Shift', code: 'ShiftLeft', windowsVirtualKeyCode: 16 })
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Control', code: 'ControlLeft', windowsVirtualKeyCode: 17 })
  await sleep(800) // TabKit이 Tabby의 후속 변경을 기다린 뒤(150ms) 순서를 바로잡는 시간
  const probe = await Promise.race([ev("(() => { const s=window.__tabkit; return s.app.tabs.map(t=>(t.customTitle||t.title).slice(-6)+'<'+(s.groupOf(t)?.name??'-')+'>') })()"), sleep(15000).then(() => 'RENDERER HUNG')])
  console.log('after:', JSON.stringify(probe))
  if (probe === 'RENDERER HUNG') {
    let paused = null
    ws.onmessage = m => { const d = JSON.parse(m.data); if (d.method === 'Debugger.paused') paused = d.params; if (d.id && pending[d.id]) { pending[d.id](d); delete pending[d.id] } }
    send('Debugger.enable'); await sleep(500); send('Debugger.pause'); await sleep(2000)
    console.log('STACK:', paused ? paused.callFrames.slice(0, 25).map(f => `${f.functionName || '(anon)'} ${f.url.split('/').slice(-2).join('/')}:${f.location.lineNumber + 1}:${f.location.columnNumber + 1}`).join(String.fromCharCode(10) + '  ') : 'no pause')
  }
  ws.close(); process.exit(0)
})()
