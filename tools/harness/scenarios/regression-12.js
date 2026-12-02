// 회귀 시나리오 12 (0.4.2): 이름표-첫 탭 공백 없음 · 그룹 끝 선 · 저장된 그룹 드래그 정렬 · 우클릭 "저장된 그룹 열기"
const st = { eval: "const s=window.__tabkit; return s.app.tabs.map(t => (t.customTitle||t.title).slice(-4) + '<' + (s.groupOf(t)?.name ?? '-') + '>')" }
const label = name => `[...document.querySelectorAll('#tabkit-overlay .tk-label')].find(l => l.innerText.includes('${name}'))`
const card = name => `[...document.querySelectorAll('tabkit-settings .tk-saved-card')].find(c => c.querySelector('input.tk-name').value === '${name}')`
module.exports = [
  { key: 'Escape' }, { wait: 400 },
  { eval: "const s=window.__tabkit; for (const t of [...s.app.tabs]) t.destroy(); document.body.click(); await new Promise(r=>setTimeout(r,800)); const btn=[...document.querySelectorAll('button.btn-tab-bar')][0]; for (let i=0; i<12 && s.app.tabs.length<3; i++) { btn.click(); await new Promise(r=>setTimeout(r,1400)) } s.app.tabs.forEach((t,i)=>{ t.customTitle=['a1','a2','x'][i] }); s.cfg.saved=[]; await s.config.save(); await s.zone.run(() => s.store.saveTabsAsGroup('A', s.app.tabs.slice(0,2))); await s.zone.run(() => s.transfer.importText(JSON.stringify({groups:[{name:'B', tabs:[{profile:'poc-auto1'}]},{name:'C', tabs:[{profile:'poc-auto1'}]}]}))); document.body.click(); await new Promise(r=>setTimeout(r,900)); return s.cfg.saved.map(g=>g.name)" },
  st,
  { eval: "return 'CHECK 1: no gap between label and first tab; group end line on the last tab'" },
  { eval: `const hs=[...document.querySelectorAll('app-root .tabs > tab-header')]; const l=${label('A')}.getBoundingClientRect(); const h=hs[0].getBoundingClientRect(); return { gap: Math.round(h.left - l.right), endShadow: getComputedStyle(hs[1]).boxShadow, notEnd: getComputedStyle(hs[0]).boxShadow }` },
  { eval: "return 'CHECK 2: context menu has a saved-group open list; clicking B opens it'" },
  { eval: "const s=window.__tabkit; const items=(await s.contextMenu.getItems(s.app.tabs[2], true))[0].submenu; const open=items.find(i=>i.label==='저장된 그룹 열기'); const sub=open.submenu.map(i=>i.label); await s.zone.run(() => open.submenu.find(i=>i.label.startsWith('B')).click()); document.body.click(); await new Promise(r=>setTimeout(r,1500)); return { top: items.map(i=>i.type==='separator'?'---':i.label), list: sub, groupsNow: [...s.groups.values()].map(g=>g.name) }" },
  { eval: "return 'CHECK 3: settings - no open buttons; drag C above A'" },
  { click: { js: "[...document.querySelectorAll('button.btn-tab-bar')].pop()" } }, { wait: 1500 },
  { click: { sel: 'a, .nav-link, button', text: 'TabKit' } }, { wait: 1000 },
  { click: { sel: 'a.nav-link', text: '탭 그룹' } }, { wait: 600 },
  { eval: "return { cards: document.querySelectorAll('tabkit-settings .tk-saved-card').length, openButtons: [...document.querySelectorAll('tabkit-settings .tk-saved-card button')].filter(b => b.innerText.trim() === '열기').length, arrows: [...document.querySelectorAll('tabkit-settings .tk-saved-card button')].filter(b => ['▲','▼'].includes(b.innerText.trim())).length, handles: document.querySelectorAll('tabkit-settings .tk-saved-card .tk-handle').length }" },
  { dragEl: { from: `${card('C')}.querySelector('.tk-handle')`, to: card('A'), edge: 'top' } }, { wait: 700 },
  { eval: "const s=window.__tabkit; return { saved: s.cfg.saved.map(g=>g.name), slots: [...document.querySelectorAll('tabkit-settings .tk-saved-card .tk-slot')].map(e=>e.innerText) }" },
  { key: 'Escape' },
]
