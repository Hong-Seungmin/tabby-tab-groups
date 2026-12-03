// 회귀 시나리오 20 (0.5.3): 같은 그룹은 동시에 하나만
// 열기 방식(추가/교체)이 없어졌는지, 이미 열린 그룹을 다시 열거나 이전 세션을 열 때 그룹이 두 번 생기지 않는지 본다.
const st = { eval: "const s=window.__tabkit; return s.app.tabs.map(t => (t.customTitle||t.title).slice(-6) + '<' + (s.groupOf(t)?.name ?? '-') + '>').join(' | ')" }
const groups = { eval: "const s=window.__tabkit; return [...s.runtime.groups.values()].filter(g => s.runtime.groupMembers(g.instanceId).length).map(g => g.name + (g.savedGroupId ? '(saved)' : '')).join(', ')" }
module.exports = [
  { key: 'Escape' }, { wait: 400 },
  { eval: "const s=window.__tabkit; for (const t of [...s.app.tabs]) t.destroy(); s.cfg.saved=[]; await s.config.save(); await s.zone.run(() => s.transfer.importText(JSON.stringify({groups:[{name:'G', openMode:'replace', tabs:[{profile:'poc-auto1', title:'g1'},{profile:'poc-auto1', title:'g2'}]}]}))); return Object.keys(s.cfg.saved[0])" },
  { eval: "return 'CHECK 1: imported group has no openMode; opening keeps existing tabs (no replace)'" },
  { click: { js: "[...document.querySelectorAll('button.btn-tab-bar')][0]" } }, { wait: 1500 },
  { eval: "const s=window.__tabkit; await s.zone.run(() => s.actions.open(s.cfg.saved[0].id)); document.body.click(); await new Promise(r=>setTimeout(r,2500)); return 'opened'" },
  st, groups,
  { eval: "return 'CHECK 2: opening G again only jumps to it'" },
  { eval: "const s=window.__tabkit; await s.zone.run(() => s.actions.open(s.cfg.saved[0].id)); await new Promise(r=>setTimeout(r,1000)); return 'again'" },
  st, groups,
  { eval: "return 'CHECK 3: unsaved group U + last session restore while G and U are open -> no duplicate groups'" },
  { eval: "const s=window.__tabkit; const t=s.app.tabs[0]; const u=s.runtime.createGroup(null, 'U', '#22aa55'); s.runtime.assign(t, u.instanceId); s.runtime.normalize(); await s.sessionRestore.saveLastSession('test'); await new Promise(r=>setTimeout(r,300)); return 'saved'" },
  st, groups,
  { eval: "const s=window.__tabkit; await s.zone.run(() => s.sessionRestore.restoreLastSession()); await new Promise(r=>setTimeout(r,2500)); return s.logger.entries.filter(e => e.event === 'session-groups-skipped').slice(-1)" },
  st, groups,
  { eval: "return 'CHECK 4: after closing G, restoring the session brings G back once'" },
  { eval: "const s=window.__tabkit; const g=s.opener.findOpen(s.cfg.saved[0].id); for (const t of s.runtime.groupMembers(g.instanceId)) t.destroy(); await new Promise(r=>setTimeout(r,800)); await s.zone.run(() => s.sessionRestore.restoreLastSession()); await new Promise(r=>setTimeout(r,2500)); return 'restored'" },
  st, groups,
  { eval: "return 'CHECK 5: settings groups tab has no open-mode select'" },
  { click: { js: "[...document.querySelectorAll('button.btn-tab-bar')].pop()" } }, { wait: 1500 },
  { click: { sel: 'a, .nav-link, button', text: 'TabKit' } }, { wait: 1000 },
  { click: { sel: 'a.nav-link', text: '탭 그룹' } }, { wait: 700 },
  { eval: "const r=document.querySelector('tabkit-settings'); return { modeSelects: r.querySelectorAll('select.tk-mode').length, text: r.innerText.includes('교체해서') || r.innerText.includes('추가해서') }" },
  { key: 'Escape' },
]
