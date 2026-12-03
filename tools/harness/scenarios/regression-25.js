// 회귀 시나리오 25 (0.6.1): 서버 정보 채널 pool, 연결 유지 시간, 끊김·응답 없음 표시
// PHASE=a : 같은 서버 탭 3개 → 채널 1개를 함께 씀, 유지 시간, 연결 끊김 → 다른 pane으로 채널 옮김, 다시 연결
// (harness가 sshsrv/stall.flag를 만들어 서버 출력을 멈춘다)
// PHASE=b : 응답 없음 표시와 마지막 값 흐림
// (harness가 stall.flag를 지운다)
// PHASE=c : 회복, 끄면 채널 정리
const phase = process.env.PHASE || 'a'
const pool = { eval: "const s=window.__tabkit; return [...s.serverInfo.pool.values()].map(e => ({ key: e.key, open: !!e.channel?.close, status: e.status, hostTab: s.app.tabs.findIndex(t => t.getAllTabs?.().includes(e.host)), results: [...e.results.entries()].map(([i, r]) => i + '=' + r.value), updatedAgo: e.lastUpdate ? Math.round((Date.now()-e.lastUpdate)/1000) : null }))" }
const opens = { eval: "const s=window.__tabkit; const ev=s.logger.entries.filter(e => e.event.startsWith('server-info')); return ev.map(e => e.event.replace('server-info-','') + (e.detail?.reason ? ':' + e.detail.reason : ''))" }
const chips = { eval: "const s=window.__tabkit; return s.app.tabs.map((tab, n) => { const t=tab.getAllTabs()[0]; const b=t.element.nativeElement.querySelector('terminal-toolbar .tk-info'); return n + (tab === s.app.activeTab ? '*' : ' ') + ': ' + (b ? [...b.children].map(x => (x.classList.contains('tk-err') ? '!' : '') + (x.classList.contains('tk-stale') ? '~' : '') + x.innerText).join(' | ') : 'none') })" }
const tip = { eval: "const s=window.__tabkit; const t=s.app.activeTab.getAllTabs()[0]; const b=t.element.nativeElement.querySelector('terminal-toolbar .tk-info'); return b ? { text: (s.serverInfo.tips.get(b) ?? '').split('\\n'), nativeTitle: b.getAttribute('title') } : null" }
// 마우스를 올린 채로 7초: 툴팁 요소가 한 번도 사라지지 않고 같은 요소로 남아 글자만 바뀌는지, 칩 요소도 그대로인지
const hover = { eval: "const s=window.__tabkit; const t=s.app.activeTab.getAllTabs()[0]; const b=t.element.nativeElement.querySelector('terminal-toolbar .tk-info'); const chips=[...b.querySelectorAll('.tk-chip')]; b.dispatchEvent(new MouseEvent('mouseenter')); const first=document.querySelector('.tk-info-tip'); const texts=new Set(); let gone=0, swapped=0; for (let i=0;i<24;i++) { await new Promise(r=>setTimeout(r,300)); const now=document.querySelector('.tk-info-tip'); if (!now) gone++; else if (now!==first) swapped++; else texts.add(now.textContent.split('\\n')[0]) } const sameChips=[...b.querySelectorAll('.tk-chip')].every((c,i)=>c===chips[i]); const rect=first?.getBoundingClientRect(); b.dispatchEvent(new MouseEvent('mouseleave')); return { tipShown: !!first, gone, swapped, distinctFirstLines: [...texts], sameChips, below: rect ? Math.round(rect.top) >= Math.round(b.getBoundingClientRect().bottom) : null, closedAfterLeave: !document.querySelector('.tk-info-tip') }" }
const select = n => ({ eval: `const s=window.__tabkit; s.zone.run(() => s.app.selectTab(s.app.tabs[${n}])); await new Promise(r=>setTimeout(r,2500)); return 'tab ${n}'` })
const wait = ms => ({ eval: `await new Promise(r=>setTimeout(r,${ms})); return 'waited ${ms}'` })

const a = [
  { key: 'Escape' }, { wait: 400 },
  { eval: "const s=window.__tabkit; s.config.store.tabkit.toolbar.info.enabled=false; for (const t of [...s.app.tabs]) t.destroy(); s.cfg.saved=[]; await s.config.save(); s.logger.entries.length=0; await s.zone.run(() => s.transfer.importText(JSON.stringify({groups:[{name:'G', tabs:[{profile:'poc-auto1', title:'a'},{profile:'poc-auto1', title:'b'},{profile:'poc-auto1', title:'c'}]}]}))); await s.zone.run(() => s.actions.open(s.cfg.saved[0].id)); document.body.click(); await new Promise(r=>setTimeout(r,2500)); for (const t of s.app.tabs) { s.zone.run(() => s.app.selectTab(t)); await new Promise(r=>setTimeout(r,2000)) } s.zone.run(() => s.app.selectTab(s.app.tabs[0])); await new Promise(r=>setTimeout(r,1000)); return s.app.tabs.map(t => t.getAllTabs()[0].session?.open)" },
  { eval: "return 'CHECK 1: enable (2 items, uptime on) -> one channel for 3 terminals of the same server'" },
  { eval: "const s=window.__tabkit; Object.assign(s.config.store.tabkit.toolbar.info, { enabled: true, interval: 3, timeout: 2, showUptime: true, items: [{ enabled: true, label: '시각', command: 'date +%H:%M:%S', profileId: '' }, { enabled: true, label: '값', command: 'echo hi', profileId: '' }] }); await s.config.save(); await new Promise(r=>setTimeout(r,5000)); return 1" },
  pool, chips, tip,
  { eval: "return 'CHECK 2: other tabs of the same server reuse it (no new channel), results show at once'" },
  select(1), chips, select(2), chips, opens,
  { eval: "return 'CHECK 3: the loop keeps streaming on the same channel'" },
  wait(7000), pool, opens,
  { eval: "return 'CHECK 3b: hover tooltip stays open while values update (no flicker), closes on leave'" },
  hover,
  { eval: "return 'CHECK 4: host pane disconnects -> its toolbar says 연결 끊김; channel moves to another terminal'" },
  { eval: "const s=window.__tabkit; const e=[...s.serverInfo.pool.values()][0]; const host=e.host; const n=s.app.tabs.findIndex(t => t.getAllTabs().includes(host)); s.zone.run(() => s.app.selectTab(s.app.tabs[n])); await new Promise(r=>setTimeout(r,800)); host.session.destroy(); await new Promise(r=>setTimeout(r,2500)); return 'killed host on tab ' + n" },
  chips, tip, pool,
  { eval: "const s=window.__tabkit; const n=s.app.tabs.findIndex(t => t.getAllTabs()[0].session?.open); s.zone.run(() => s.app.selectTab(s.app.tabs[n])); await new Promise(r=>setTimeout(r,5000)); return 'moved to tab ' + n" },
  pool, chips, opens,
  { eval: "return 'CHECK 5: reconnect the dropped terminal -> uptime restarts'" },
  { eval: "const s=window.__tabkit; const t=s.app.tabs.map(x => x.getAllTabs()[0]).find(p => !p.session?.open); const n=s.app.tabs.findIndex(x => x.getAllTabs()[0] === t); await s.zone.run(() => t.reconnect()); s.zone.run(() => s.app.selectTab(s.app.tabs[n])); await new Promise(r=>setTimeout(r,5000)); return 'reconnected tab ' + n" },
  chips,
]
const b = [
  { eval: "return 'CHECK 6: server stops answering -> 응답 없음, last values dimmed'" },
  wait(26000), pool, chips, tip,
]
const c = [
  { eval: "return 'CHECK 7: server answers again -> recovers'" },
  wait(24000), pool, chips,
  { eval: "return 'CHECK 8: disable -> channels closed, chips removed'" },
  { eval: "const s=window.__tabkit; s.config.store.tabkit.toolbar.info.enabled=false; await s.config.save(); await new Promise(r=>setTimeout(r,1500)); return s.serverInfo.pool.size" },
  chips, opens,
]
module.exports = { a, b, c }[phase]
