// 회귀 시나리오 4: 프로필 그룹 → 그룹, 내보내기/가져오기(F8), 탭 상태 확장 API(F7)
// 사전 조건: 테스트용 Tabby가 별도 데스크톱에서 실행 중, 프로필 poc-user1 / poc-auto1 존재
const c = require('../common')
const st = { eval: "const s=window.__tabGroups; return s.app.tabs.map(t => (t===s.app.activeTab?'*':'') + (t.customTitle||t.title).slice(-12) + '[' + t.constructor.name.replace('Component','') + ']<' + (s.groupOf(t)?.name ?? '-') + '>')" }
const saved = { eval: "const s=window.__tabGroups; return s.cfg.saved.map(g => g.name + ':' + g.tabs.length)" }
module.exports = [
  { key: 'Escape' }, { wait: 300 }, c.resetTabs,
  { eval: `const s=window.__tabGroups; s.cfg.saved=[];
    const store=s.config.store;
    store.groups = [...(store.groups||[]).filter(g=>g.id!=='pocgrp'), { id: 'pocgrp', name: 'POC 서버들' }];
    for (const p of store.profiles) { if (p.name==='poc-user1' || p.name==='poc-auto1') p.group='pocgrp' }
    await s.config.save(); return 'profile group ready'` },
  { eval: "return 'STEP create from profile group'" },
  { eval: "const s=window.__tabGroups; s.zone.run(() => s.transfer.createFromProfileGroup()); return 'picker'" }, { wait: 800 }, { modals: 1 },
  { click: { sel: '.list-group-item', text: 'POC 서버들' } }, { wait: 1000 }, saved,
  { eval: "return 'STEP export: no secrets, format'" },
  { eval: `const s=window.__tabGroups; const g=s.cfg.saved[0]; g.tabs[0].token.children[0].profile.options.password='LEAK'; const txt=s.transfer.exportText(); const d=JSON.parse(txt); return { format: d.format, version: d.version, groups: d.groups.length, leak: txt.includes('LEAK'), passwordKey: /"password"\\s*:/.test(txt) }` },
  { eval: "return 'STEP import simplified JSON (one missing profile)'" },
  { eval: `const s=window.__tabGroups; const r = await s.zone.run(() => s.transfer.importText(JSON.stringify({ groups: [ { name: 'POC 서버들', openMode: 'replace', tabs: [ { profile: 'poc-auto1', title: 'AUTO', color: '#12a594' }, { profile: 'does-not-exist' } ] } ] }))); return r` },
  saved,
  { eval: "return 'STEP contributor round trip'" },
  { eval: `const s=window.__tabGroups; window.__restored=[];
    s.contrib.contributors = [{ id: 'fake', capture: async t => ({ title: t.customTitle || t.title }), restore: async (t, d) => { window.__restored.push(d) } }];
    return 'fake contributor installed'` },
  { click: { js: "[...document.querySelectorAll('button.btn-tab-bar')][0]" } }, { wait: 1500 },
  { eval: "const s=window.__tabGroups; const g = await s.zone.run(() => s.store.saveTabsAsGroup('contrib-test', [...s.app.tabs])); return JSON.stringify(g.tabs[0].token['x-tab-groups'])" },
  c.resetTabs,
  { eval: "const s=window.__tabGroups; const g=s.cfg.saved.find(x=>x.name==='contrib-test'); await s.zone.run(() => s.actions.open(g.id)); document.body.click(); await new Promise(r=>setTimeout(r,1500)); return { restored: window.__restored }" },
  st,
  { eval: "const s=window.__tabGroups; s.contrib.contributors = []; return 'cleanup'" },
]
