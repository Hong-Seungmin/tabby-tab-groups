// 회귀 시나리오 5: 드래그 판정 수정 · 그룹 접기/펼치기
// 사전 조건: 테스트용 Tabby가 별도 데스크톱에서 실행 중
const c = require('../common')
const st = { eval: "const s=window.__tabkit; return s.app.tabs.map(t => (t.customTitle||t.title).slice(-6) + '<' + (s.groupOf(t)?.name ?? '-') + '>')" }
const plus = { click: { js: "[...document.querySelectorAll('button.btn-tab-bar')][0]" } }
// 탭 4개(t1..t4)를 만들고 t1~t3을 그룹 g로 묶는다. t4는 그룹 밖
const setup = [
  { key: 'Escape' }, { wait: 300 }, c.resetTabs,
  // 새 탭 버튼 클릭이 가끔 반영되지 않으므로, 정확히 4개가 될 때까지 확인한다 (아니면 중단)
  { eval: "const s=window.__tabkit; const btn=[...document.querySelectorAll('button.btn-tab-bar')][0]; for (let i=0; i<12 && s.app.tabs.length<4; i++) { btn.click(); await new Promise(r=>setTimeout(r,1500)) } if (s.app.tabs.length !== 4) throw new Error('setup: tabs=' + s.app.tabs.length); return 'tabs: 4'" },
  { eval: "const s=window.__tabkit; s.app.tabs.forEach((t,i)=>{ t.customTitle='t'+(i+1) }); s.app.emitTabsChanged(); s.cfg.saved=[]; await s.config.save(); await s.zone.run(() => s.store.saveTabsAsGroup('g', s.app.tabs.slice(0,3))); document.body.click(); await new Promise(r=>setTimeout(r,600)); return 'setup'" },
]
module.exports = [
  ...setup, st,
  { eval: "return 'CASE A: drag t4 (outside, adjacent to group) between t2 and t3 -> expect t4 joins, t3 stays'" },
  { drag: { from: 3, to: 1, side: 'after' } }, { wait: 1200 }, st,
  ...setup,
  { eval: "return 'CASE A2: t4 first, drag t4 between t1 and t2'" },
  { eval: "const s=window.__tabkit; if (s.app.tabs.length !== 4) throw new Error('need 4 tabs'); const t4=s.app.tabs[3]; s.tabOrder.applyOrder([t4, ...s.app.tabs.slice(0,3)]); document.body.click(); await new Promise(r=>setTimeout(r,600)); return 'reordered'" }, st,
  { drag: { from: 0, to: 1, side: 'after' } }, { wait: 1200 }, st,
  ...setup,
  { eval: "return 'CASE B: drag head t1 between t2 and t3 -> expect t2,t1,t3 all in g'" },
  { drag: { from: 0, to: 1, side: 'after' } }, { wait: 1200 }, st,
  { eval: "return 'CASE B2: drag new head t2 to the end of group (after t3) -> stays in group'" },
  { drag: { from: 0, to: 2, side: 'after' } }, { wait: 1200 }, st,
  { eval: "return 'CASE C: drag group chip past t4 -> whole group moves after t4'" },
  { drag: { from: 0, to: 3, side: 'after', byChip: true } }, { wait: 1200 }, st,
  { eval: "return 'CASE C2: drag first tab body (not chip) out past the group -> only that tab leaves'" },
  { drag: { from: 1, to: 0, side: 'before' } }, { wait: 1200 }, st,
  { eval: "return 'CASE D: collapse by clicking chip'" },
  { click: { js: "document.querySelector('app-root .tabs > tab-header > .tg-chip')" } }, { wait: 800 },
  { eval: "return [...document.querySelectorAll('app-root .tabs > tab-header')].map(h => (h.classList.contains('tg-hidden') ? 'HIDDEN ' : '') + (h.querySelector('.tg-chip')?.textContent || '') )" },
  { eval: "return 'CASE D2: activate a hidden tab -> group expands'" },
  { eval: "const s=window.__tabkit; const g=[...s.groups.values()][0]; const hidden=s.groupMembers(g.instanceId)[1]; s.zone.run(() => s.app.selectTab(hidden)); await new Promise(r=>setTimeout(r,800)); return { collapsed: g.collapsed, hiddenCount: document.querySelectorAll('app-root .tabs > tab-header.tg-hidden').length }" },
  { eval: "return 'CASE D3: collapse via hotkey handler, then chip click expands'" },
  { eval: "const s=window.__tabkit; s.zone.run(() => s['onHotkey']('tabkit-toggle-collapse')); await new Promise(r=>setTimeout(r,600)); return document.querySelectorAll('app-root .tabs > tab-header.tg-hidden').length" },
  { click: { js: "document.querySelector('app-root .tabs > tab-header > .tg-chip')" } }, { wait: 600 },
  { eval: "return document.querySelectorAll('app-root .tabs > tab-header.tg-hidden').length" },
]
