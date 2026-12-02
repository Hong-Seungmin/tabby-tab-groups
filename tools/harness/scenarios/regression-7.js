// 회귀 시나리오 7 (0.3.0 피드백): 더미 탭 · 우클릭 메뉴 · 빼기 위치 · 이름표(겹침/클릭/드래그) · 툴바 메뉴 · 세션 기록 중복
const st = { eval: "const s=window.__tabkit; return s.app.tabs.map(t => (t.customTitle||t.title).slice(-6) + '<' + (s.groupOf(t)?.name ?? '-') + '>')" }
const labels = items => `(${items}).map(i => i.type === 'separator' ? '---' : (i.label + (i.enabled === false ? ' [off]' : '') + (i.submenu ? ' >' : '')))`
const setup = [
  { key: 'Escape' }, { wait: 400 },
  { eval: "const s=window.__tabkit; for (const t of [...s.app.tabs]) t.destroy(); document.body.click(); await new Promise(r=>setTimeout(r,800)); const btn=[...document.querySelectorAll('button.btn-tab-bar')][0]; for (let i=0; i<12 && s.app.tabs.length<4; i++) { btn.click(); await new Promise(r=>setTimeout(r,1500)) } if (s.app.tabs.length !== 4) throw new Error('tabs=' + s.app.tabs.length); s.app.tabs.forEach((t,i)=>{ t.customTitle='t'+(i+1) }); s.cfg.saved=[]; await s.config.save(); await s.zone.run(() => s.store.saveTabsAsGroup('그룹A', s.app.tabs.slice(0,3))); document.body.click(); await new Promise(r=>setTimeout(r,800)); return 'setup'" },
]
module.exports = [
  ...setup, st,
  { eval: "return 'CHECK 1: dummy-tab bug - menu for a split pane must be empty, addToGroup(pane) no-op'" },
  { eval: `const s=window.__tabkit; const top=s.app.tabs[3]; const pane=top.getAllTabs()[0];
     const forPane = await s.contextMenu.getItems(pane, true);
     s.zone.run(() => s.runtime.addToGroup(pane, [...s.groups.keys()][0]));
     await new Promise(r=>setTimeout(r,500));
     return { paneMenu: forPane.length, tabsAfter: s.app.tabs.length, paneInTabBar: s.app.tabs.includes(pane) }` },
  { eval: "return 'CHECK 2: context menu - single TabKit root; add disabled for grouped tab'" },
  { eval: `const s=window.__tabkit; const grouped = await s.contextMenu.getItems(s.app.tabs[1], true); const free = await s.contextMenu.getItems(s.app.tabs[3], true);
     return { root: grouped.map(i=>i.label), grouped: ${labels('grouped[0].submenu')}, free: ${labels('free[0].submenu')} }` },
  { eval: "return 'CHECK 3: remove middle tab t2 -> moves to the right of the group'" },
  { eval: "const s=window.__tabkit; s.zone.run(() => s.runtime.removeFromGroup(s.app.tabs[1])); document.body.click(); await new Promise(r=>setTimeout(r,600)); return 'removed'" }, st,
  ...setup,
  { eval: "return 'CHECK 4: chip does not overlap the tab title; header padded by chip width'" },
  { eval: `const h=document.querySelectorAll('app-root .tabs > tab-header')[0]; const chip=document.querySelector('#tabkit-overlay .tk-label'); const name=h.querySelector('.name');
     const c=chip.getBoundingClientRect(), n=name.getBoundingClientRect();
     return { chip: chip.innerText, chipRight: Math.round(c.right), titleLeft: Math.round(n.left), overlap: c.right > n.left + 1, chipHeight: Math.round(c.height), padding: getComputedStyle(h).paddingLeft }` },
  { eval: "return 'CHECK 5: click anywhere on chip toggles collapse'" },
  { click: { js: "document.querySelector('#tabkit-overlay .tk-label')" } }, { wait: 600 },
  { eval: "return { chip: document.querySelector('#tabkit-overlay .tk-label').innerText, hidden: document.querySelectorAll('tab-header.tg-hidden').length }" },
  { click: { js: "document.querySelector('#tabkit-overlay .tk-label')" } }, { wait: 600 },
  { eval: "return { chip: document.querySelector('#tabkit-overlay .tk-label').innerText, hidden: document.querySelectorAll('tab-header.tg-hidden').length }" },
  { eval: "return 'CHECK 6: drag group by chip past t4 -> whole group moves'" },
  { drag: { from: 0, to: 3, side: 'after', byChip: true } }, { wait: 1200 }, st,
  { eval: "return 'CHECK 7: drag first tab body (not chip) out of group -> that tab leaves the group'" },
  { drag: { from: 1, to: 0, side: 'before' } }, { wait: 1200 }, st,
  { eval: "return 'CHECK 8: toolbar menu = groups + previous sessions, no save items'" },
  { eval: "const s=window.__tabkit; await s.sessionRestore.saveLastSession('exit'); await s.sessionRestore.saveLastSession('exit'); return 'history entries: ' + s.sessionRestore.listHistory().length" },
  { click: { js: "[...document.querySelectorAll('button.btn-tab-bar')].find(b => b.innerHTML.includes('M4.5 3.5v-1'))" } }, { wait: 800 },
  { eval: "return [...document.querySelectorAll('ngb-modal-window .list-group-item')].map(e => e.innerText.replace(/\\\\s+/g, ' ').trim().slice(0, 60))" },
  { key: 'Escape' }, { wait: 400 },
]
