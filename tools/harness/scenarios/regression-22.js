// 회귀 시나리오 22 (0.6.0): 자동 그룹 배정 (정규식 규칙)
// 그룹 밖에서 새로 연 탭만 규칙에 따라 그룹에 들어가는지, 그룹 열기로 연 탭과 꺼진 규칙·잘못된 식은 무시되는지 본다.
const st = { eval: "const s=window.__tabkit; return s.app.tabs.map(t => (t.customTitle||t.title).slice(-8) + '<' + (s.groupOf(t)?.name ?? '-') + '>').join(' | ')" }
const dup = { eval: "const s=window.__tabkit; const src=s.app.tabs.find(t => !s.groupOf(t)); await s.zone.run(() => s.app.duplicateTab(src)); await new Promise(r=>setTimeout(r,2500)); return 'duplicated ' + (src.customTitle||src.title)" }
const rules = r => ({ eval: `const s=window.__tabkit; s.config.store.tabkit.autoGroup.rules=${JSON.stringify(r)}; s.config.store.tabkit.autoGroup.enabled=true; await s.config.save(); return s.config.store.tabkit.autoGroup.rules.length` })
module.exports = [
  { key: 'Escape' }, { wait: 400 },
  { eval: "const s=window.__tabkit; for (const t of [...s.app.tabs]) t.destroy(); s.cfg.saved=[]; s.config.store.tabkit.autoGroup.rules=[]; await s.config.save(); await s.zone.run(() => s.transfer.importText(JSON.stringify({groups:[{name:'G', tabs:[{profile:'poc-auto1', title:'web1'},{profile:'poc-auto1', title:'web2'}]},{name:'운영', color:'#e5484d', tabs:[{profile:'poc-auto1', title:'ops'}]}]}))); await s.zone.run(() => s.actions.open(s.cfg.saved[0].id)); document.body.click(); await new Promise(r=>setTimeout(r,2500)); s.runtime.removeFromGroup(s.app.tabs[1]); await new Promise(r=>setTimeout(r,500)); return s.autoGroup.ready" },
  st,
  { eval: "return 'CHECK 1: no rules -> duplicated ungrouped tab stays out of groups'" },
  dup, st,
  { eval: "return 'CHECK 2: host rule -> new tab goes to 운영 (saved group color), a second one joins the same open group'" },
  rules([{ enabled: true, field: 'host', pattern: '^127\\.0\\.0\\.', group: '운영' }]),
  dup, st,
  { eval: "const s=window.__tabkit; const g=s.runtime.groupOf(s.app.tabs[s.app.tabs.length-1]); return g ? { name: g.name, color: g.color, linked: !!g.savedGroupId } : null" },
  dup, st,
  { eval: "return 'CHECK 3: opening a saved group is not affected by rules'" },
  { eval: "const s=window.__tabkit; await s.zone.run(() => s.actions.open(s.cfg.saved[0].id)); await new Promise(r=>setTimeout(r,1500)); for (const t of s.runtime.groupMembers(s.opener.findOpen(s.cfg.saved[0].id).instanceId)) t.destroy(); await new Promise(r=>setTimeout(r,500)); await s.zone.run(() => s.actions.open(s.cfg.saved[0].id)); document.body.click(); await new Promise(r=>setTimeout(r,2500)); return 'reopened G'" },
  st,
  { eval: "return 'CHECK 4: first matching rule wins; disabled rule and invalid regex are skipped; title field works'" },
  rules([{ enabled: false, field: 'host', pattern: '.', group: 'OFF' }, { enabled: true, field: 'host', pattern: '([', group: 'BAD' }, { enabled: true, field: 'title', pattern: 'web', group: 'WEB' }, { enabled: true, field: 'host', pattern: '127', group: '운영' }]),
  dup, st,
  { eval: "return 'CHECK 5: feature off -> nothing happens'" },
  { eval: "const s=window.__tabkit; s.config.store.tabkit.autoGroup.enabled=false; await s.config.save(); return 1" },
  dup, st,
  { eval: "return 'CHECK 6: settings show rules with match counts'" },
  { eval: "const s=window.__tabkit; s.config.store.tabkit.autoGroup.enabled=true; await s.config.save(); return 1" },
  { click: { js: "[...document.querySelectorAll('button.btn-tab-bar')].pop()" } }, { wait: 1500 },
  { click: { sel: 'a, .nav-link, button', text: 'TabKit' } }, { wait: 1000 },
  { click: { sel: 'a.nav-link', text: '탭 그룹' } }, { wait: 700 },
  { eval: "const r=document.querySelector('tabkit-settings'); return [...r.querySelectorAll('.tk-rule')].map(row => [...row.querySelectorAll('input')].map(i=>i.value).join(' → ') + ' : ' + row.querySelector('.tk-match').innerText + (row.querySelector('.is-invalid') ? ' [invalid]' : ''))" },
  { key: 'Escape' },
  { eval: "const s=window.__tabkit; s.config.store.tabkit.autoGroup.rules=[]; await s.config.save(); return 'cleaned'" },
]
