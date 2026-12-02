// 회귀 시나리오 10 (0.4.0): 이름표 분리 구조 · 접기 연쇄 버그 · 그룹 단위 드래그(미리보기) · 화면 내용 복원 제거
const st = { eval: "const s=window.__tabkit; return s.app.tabs.map(t => (s.app.activeTab===t?'*':'') + (t.customTitle||t.title).slice(-4) + '<' + (s.groupOf(t)?.name ?? '-') + (s.groupOf(t)?.collapsed ? ':C' : '') + '>')" }
const label = name => `[...document.querySelectorAll('#tabkit-overlay .tk-label')].find(l => l.innerText.includes('${name}'))`
const header = i => `document.querySelectorAll('app-root .tabs > tab-header')[${i}]`
// 탭 6개: [G1: a1 a2] [G2: b1 b2] x y
const setup = [
  { key: 'Escape' }, { wait: 400 },
  { eval: "const s=window.__tabkit; for (const t of [...s.app.tabs]) t.destroy(); document.body.click(); await new Promise(r=>setTimeout(r,800)); const btn=[...document.querySelectorAll('button.btn-tab-bar')][0]; for (let i=0; i<16 && s.app.tabs.length<6; i++) { btn.click(); await new Promise(r=>setTimeout(r,1400)) } await new Promise(r=>setTimeout(r,1500)); for (const t of s.app.tabs.slice(6)) t.destroy(); document.body.click(); await new Promise(r=>setTimeout(r,600)); if (s.app.tabs.length !== 6) throw new Error('tabs=' + s.app.tabs.length); s.app.tabs.forEach((t,i)=>{ t.customTitle=['a1','a2','b1','b2','x','y'][i] }); s.cfg.saved=[]; await s.config.save(); await s.zone.run(() => s.store.saveTabsAsGroup('G1', s.app.tabs.slice(0,2))); await s.zone.run(() => s.store.saveTabsAsGroup('G2', s.app.tabs.slice(2,4))); document.body.click(); await new Promise(r=>setTimeout(r,900)); return 'setup'" },
]
module.exports = [
  ...setup, st,
  { eval: "return 'CHECK 1: label is not inside a tab header; no overlap with the first tab'" },
  { eval: `const l=${label('G1')}; const h=${header(0)}; const lr=l.getBoundingClientRect(), hr=h.getBoundingClientRect(); return { labelInsideHeader: !!h.querySelector('.tk-label, .tg-chip'), labelRight: Math.round(lr.right), firstTabLeft: Math.round(hr.left), overlap: lr.right > hr.left + 1, sameRow: Math.abs(lr.top - hr.top) < 2 }` },
  { eval: "return 'CHECK 2: collapse bug - G2 active, collapse G1, collapse G2, collapse G1 again -> no group re-expands'" },
  { click: { js: header(2) } }, { wait: 500 },
  { click: { js: label('G1') } }, { wait: 600 }, st,
  { click: { js: label('G2') } }, { wait: 600 }, st,
  { click: { js: label('G1') } }, { wait: 600 }, st,
  { click: { js: label('G1') } }, { wait: 600 }, st,
  { click: { js: label('G2') } }, { wait: 600 }, st,
  ...setup,
  { eval: "return 'CHECK 3: drag G1 label onto the middle of G2 (between b1 and b2) -> preview shows G2 moving aside as a whole; drop never lands inside G2'" },
  { dragEl: { from: label('G1'), to: header(3), axis: 'x', edge: 'left', midEval: `return { srcMoved: getComputedStyle(${header(0)}).transform !== 'none', g2Shift: [${header(2)}, ${header(3)}].map(h => h.style.transform), xShift: ${header(4)}.style.transform, labelG2: ${label('G2')}.style.transform }` } }, { wait: 900 }, st,
  { eval: "return 'CHECK 4: drag G1 label back before G2 -> G1 first'" },
  { dragEl: { from: label('G1'), to: label('G2'), axis: 'x', edge: 'left' } }, { wait: 900 }, st,
  { eval: "return 'CHECK 5: drag G2 label to the end (after y)'" },
  { dragEl: { from: label('G2'), to: header(5), axis: 'x', edge: 'right' } }, { wait: 900 }, st,
  { eval: "return 'CHECK 6: Escape during drag cancels'" },
  { dragEl: { from: label('G1'), to: header(5), axis: 'x', edge: 'right', cancel: true } }, { wait: 900 }, st,
  { eval: "return 'CHECK 7: collapsed group drags as a unit too'" },
  { click: { js: label('G1') } }, { wait: 600 },
  { dragEl: { from: label('G1'), to: header(3), axis: 'x', edge: 'right' } }, { wait: 900 }, st,
  { eval: "return 'CHECK 8: saved screen content is not restored (no History restored)'" },
  { eval: "const s=window.__tabkit; const p=JSON.parse(JSON.stringify(s.config.store.profiles.find(x=>x.name==='poc-auto1'))); p.clearServiceMessagesOnConnect=false; const tok={ type:'app:split-tab', ratios:[1], orientation:'h', tabCustomTitle:'scr', children:[{ type:'app:ssh-tab', profile:p, savedState:'OLD SCREEN LINE\\r\\n' }] }; const opened = await s.zone.run(() => s.opener.openItems([{ token: tok, connect: 'immediate', group: null }])); s.zone.run(() => s.app.selectTab(opened[0])); document.body.click(); await new Promise(r=>setTimeout(r,3000)); const x=opened[0].getAllTabs()[0].frontend.xterm.buffer.active; const lines=[]; for(let i=0;i<x.length;i++){ const l=x.getLine(i)?.translateToString(true); if(l) lines.push(l) } return { hasOld: lines.some(l=>l.includes('OLD SCREEN')), historyRestored: lines.some(l=>l.includes('History restored')), lines: lines.slice(0,4) }" },
]
