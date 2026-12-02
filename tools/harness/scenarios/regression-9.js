// 회귀 시나리오 9 (0.3.1): 접힌 그룹은 이름표만 · 우클릭 메뉴 배치 · 탭 모두 닫기 확인
const st = { eval: "const s=window.__tabkit; return s.app.tabs.map(t => (s.app.activeTab===t?'*':'') + (t.customTitle||t.title).slice(-6) + '<' + (s.groupOf(t)?.name ?? '-') + '>')" }
const labels = items => `(${items}).map(i => i.type === 'separator' ? '---' : (i.label + (i.enabled === false ? ' [off]' : '') + (i.submenu ? ' >' : '')))`
module.exports = [
  { key: 'Escape' }, { wait: 400 },
  { eval: "const s=window.__tabkit; for (const t of [...s.app.tabs]) t.destroy(); document.body.click(); await new Promise(r=>setTimeout(r,800)); const btn=[...document.querySelectorAll('button.btn-tab-bar')][0]; for (let i=0; i<12 && s.app.tabs.length<4; i++) { btn.click(); await new Promise(r=>setTimeout(r,1500)) } if (s.app.tabs.length !== 4) throw new Error('tabs=' + s.app.tabs.length); s.app.tabs.forEach((t,i)=>{ t.customTitle='t'+(i+1) }); s.cfg.saved=[]; await s.config.save(); await s.zone.run(() => s.store.saveTabsAsGroup('운영', s.app.tabs.slice(0,3))); s.zone.run(() => s.app.selectTab(s.app.tabs[1])); document.body.click(); await new Promise(r=>setTimeout(r,800)); return 'setup'" },
  st,
  { eval: "return 'CHECK 1: collapse while a group tab is active -> only the label remains, active moves outside'" },
  { click: { js: "document.querySelector('app-root .tabs > tab-header .tg-chip')" } }, { wait: 800 },
  { eval: `const hs=[...document.querySelectorAll('app-root .tabs > tab-header')]; const head=hs[0]; const chip=head.querySelector('.tg-chip');
     const visibleChildren=[...head.children].filter(c => c !== chip && getComputedStyle(c).display !== 'none').length;
     return { headWidth: Math.round(head.getBoundingClientRect().width), chipWidth: Math.round(chip.getBoundingClientRect().width), visibleChildrenBesideChip: visibleChildren,
              hiddenTabs: hs.filter(h => getComputedStyle(h).display === 'none').length, chip: chip.innerText.replace(/\\s+/g,' ') }` },
  st,
  { eval: "return 'CHECK 2: click the label again -> expands'" },
  { click: { js: "document.querySelector('app-root .tabs > tab-header .tg-chip')" } }, { wait: 800 },
  { eval: "const hs=[...document.querySelectorAll('app-root .tabs > tab-header')]; return { hiddenTabs: hs.filter(h => getComputedStyle(h).display === 'none').length, headTitleVisible: getComputedStyle(hs[0].querySelector('.name')).display !== 'none' }" },
  { eval: "return 'CHECK 3: context menu layout'" },
  { eval: `const s=window.__tabkit; const g = await s.contextMenu.getItems(s.app.tabs[1], true); const f = await s.contextMenu.getItems(s.app.tabs[3], true); return { grouped: ${labels('g[0].submenu')}, free: ${labels('f[0].submenu')} }` },
  { eval: "return 'CHECK 4: close-all asks first; cancel keeps tabs'" },
  { eval: "const s=window.__tabkit; const g=[...s.groups.values()][0]; s.zone.run(() => s.actions.confirmCloseGroup(g.instanceId)); await new Promise(r=>setTimeout(r,700)); return [...document.querySelectorAll('ngb-modal-window')].map(m => m.innerText.replace(/\\s+/g,' ').slice(0,120))" },
  { click: { sel: '.list-group-item', text: '취소' } }, { wait: 600 }, st,
]
