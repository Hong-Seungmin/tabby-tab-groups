// 회귀 시나리오 2: 그룹으로 저장(F2) · 그룹 열기(F3) · 실행 진입점(F5)
// 사전 조건: 테스트용 Tabby가 별도 데스크톱에서 CDP 포트로 실행 중 (SSH 서버 불필요)
const c = require('../common')
const st = { eval: "const s=window.__tabkit; return s.app.tabs.map(t => (t===s.app.activeTab?'*':'') + (t.customTitle||t.title).slice(-8) + '<' + (s.groupOf(t)?.name ?? '-') + '>')" }
const saved = { eval: "const s=window.__tabkit; return s.cfg.saved.map(g => g.name + ':' + g.tabs.length + (g.openMode ? ':' + g.openMode : '') + (g.lastUsedAt ? ':used' : ''))" }
const plus = { click: { js: "[...document.querySelectorAll('button.btn-tab-bar')][0]" } }
const menuItems = { eval: "return [...document.querySelectorAll('ngb-modal-window .list-group-item')].map(e => e.innerText.replace(/\\s+/g, ' ').trim())" }
module.exports = [
  { key: 'Escape' }, { wait: 300 }, c.resetTabs,
  { eval: "const s=window.__tabkit; s.cfg.saved=[]; await s.config.save(); return 'clean'" },
  plus, { wait: 1500 }, plus, { wait: 1500 },
  { eval: "return 'STEP save all as dev'" },
  { eval: "const s=window.__tabkit; s.zone.run(() => s.actions.saveWithPrompt('all')); await new Promise(r=>setTimeout(r,700)); return 'prompt'" },
  { type: 'dev' }, { key: 'Enter' }, { wait: 1200 }, saved, st,
  { eval: "return 'STEP menu contents'" },
  { click: c.toolbar }, { wait: 700 }, menuItems, { key: 'Escape' }, { wait: 300 }, { click: c.toolbar }, { wait: 700 },
  { eval: "return 'STEP open dev while open: expect no new tabs'" },
  { click: { sel: '.list-group-item', text: 'dev' } }, { wait: 1200 }, st,
  { eval: "return 'STEP save all as dev again -> choose new group'" },
  { eval: "const s=window.__tabkit; s.zone.run(() => s.actions.saveWithPrompt('all')); await new Promise(r=>setTimeout(r,700)); return 'prompt'" },
  { type: 'dev' }, { key: 'Enter' }, { wait: 900 }, { modals: 1 },
  { click: { sel: '.list-group-item', text: '새 그룹으로 저장' } }, { wait: 1200 }, saved, st,
  { eval: "return 'STEP close all, open slot 1 via hotkey handler'" },
  c.resetTabs,
  { eval: "const s=window.__tabkit; await s.zone.run(() => s.actions.openSlot(1)); document.body.click(); await new Promise(r=>setTimeout(r,1500)); return 'slot1 opened'" }, st, saved,
  { eval: "return 'STEP replace mode: mark dev (2) as replace and open it'" },
  { eval: "const s=window.__tabkit; const g=s.cfg.saved[1]; await s.store.update(g.id, { openMode: 'replace' }); await s.zone.run(() => s.actions.open(g.id)); document.body.click(); await new Promise(r=>setTimeout(r,2000)); return 'opened replace'" },
  { modals: 1 }, st,
  { eval: "return 'STEP commands provider'" },
  { eval: "const s=window.__tabkit; const cmds = await s.commands.provide({}); return cmds.map(c => c.label)" },
]
