// 회귀 시나리오 23 (0.6.0): 작업 공간 (이름 붙여 저장한 탭·그룹 전체)
const st = { eval: "const s=window.__tabkit; return s.app.tabs.map(t => (t.customTitle||t.title).slice(-8) + '<' + (s.groupOf(t)?.name ?? '-') + '>').join(' | ')" }
const ws = { eval: "const s=window.__tabkit; return s.cfg.workspaces.map(w => w.name + ': ' + s.workspaces.describe(w) + (JSON.stringify(w).includes('password') ? ' [HAS PASSWORD]' : ''))" }
const menuItems = { eval: "return [...document.querySelectorAll('ngb-modal-window .list-group-item')].map(e => e.innerText.replace(/\\s+/g, ' ').trim()).filter(t => t.includes('작업 공간') || t.startsWith('W'))" }
module.exports = [
  { key: 'Escape' }, { wait: 400 },
  { eval: "const s=window.__tabkit; for (const t of [...s.app.tabs]) t.destroy(); s.cfg.saved=[]; s.cfg.workspaces=[]; await s.config.save(); await s.zone.run(() => s.transfer.importText(JSON.stringify({groups:[{name:'G', tabs:[{profile:'poc-auto1', title:'web1'},{profile:'poc-auto1', title:'web2'}]}]}))); await s.zone.run(() => s.actions.open(s.cfg.saved[0].id)); document.body.click(); await new Promise(r=>setTimeout(r,2500)); const u=s.runtime.createGroup(null, 'U', '#22aa55'); s.runtime.assign(s.app.tabs[1], u.instanceId); s.runtime.normalize(); return 'ready'" },
  st,
  { eval: "return 'CHECK 1: save as workspace W1 via the prompt'" },
  { eval: "const s=window.__tabkit; s.zone.run(() => s.workspaces.saveWithPrompt()); await new Promise(r=>setTimeout(r,700)); return 'prompt'" },
  { type: 'W1' }, { key: 'Enter' }, { wait: 1200 }, ws,
  { eval: "return 'CHECK 2: TabKit menu lists the workspace and the save item'" },
  { eval: "const s=window.__tabkit; s.zone.run(() => s.actions.showMenu()); await new Promise(r=>setTimeout(r,700)); return 1" },
  menuItems, { key: 'Escape' }, { wait: 400 },
  { eval: "return 'CHECK 3: close everything, open W1 -> tabs and groups (G linked, U) come back'" },
  { eval: "const s=window.__tabkit; for (const t of [...s.app.tabs]) t.destroy(); await new Promise(r=>setTimeout(r,800)); await s.zone.run(() => s.workspaces.open(s.cfg.workspaces[0].id)); document.body.click(); await new Promise(r=>setTimeout(r,2500)); return [...s.runtime.groups.values()].filter(g => s.runtime.groupMembers(g.instanceId).length).map(g => g.name + (g.savedGroupId ? '(saved)' : ''))" },
  st,
  { eval: "return 'CHECK 4: opening W1 again skips the open groups'" },
  { eval: "const s=window.__tabkit; await s.zone.run(() => s.workspaces.open(s.cfg.workspaces[0].id)); await new Promise(r=>setTimeout(r,1500)); return s.logger.entries.filter(e => e.event === 'session-groups-skipped').slice(-1).map(e => e.detail)" },
  st,
  { eval: "return 'CHECK 5: same name -> overwrite prompt; rename; remove'" },
  { eval: "const s=window.__tabkit; s.app.tabs[s.app.tabs.length-1].destroy(); await new Promise(r=>setTimeout(r,500)); s.zone.run(() => s.workspaces.saveWithPrompt()); await new Promise(r=>setTimeout(r,700)); return 'prompt'" },
  { type: 'W1' }, { key: 'Enter' }, { wait: 900 }, { modals: 1 },
  { click: { sel: '.list-group-item', text: '덮어쓰기' } }, { wait: 1000 }, ws,
  { eval: "const s=window.__tabkit; await s.workspaces.rename(s.cfg.workspaces[0].id, 'W1-renamed'); return s.cfg.workspaces.map(w => w.name)" },
  { eval: "return 'CHECK 6: settings general tab shows the workspace list'" },
  { click: { js: "[...document.querySelectorAll('button.btn-tab-bar')].pop()" } }, { wait: 1500 },
  { click: { sel: 'a, .nav-link, button', text: 'TabKit' } }, { wait: 1000 },
  { eval: "const r=document.querySelector('tabkit-settings'); return { headings: [...r.querySelectorAll('h5')].map(h=>h.innerText.trim()), rows: [...r.querySelectorAll('.tk-ws')].map(x => x.querySelector('input').value + ' | ' + x.querySelector('.tk-small').innerText) }" },
  { key: 'Escape' },
  { eval: "const s=window.__tabkit; await s.workspaces.remove(s.cfg.workspaces[0].id); return s.cfg.workspaces.length" },
]
