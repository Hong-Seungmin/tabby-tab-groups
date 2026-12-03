// 회귀 시나리오 19 (0.5.2): 설정 화면 정리
// 가져오기·내보내기가 일반 탭으로 옮겨졌는지, 선택 상자와 각 선택지에 설명 툴팁(title)이 붙는지 본다.
const root = "document.querySelector('tabkit-settings')"
const tips = sel => `return [...${root}.querySelectorAll('${sel}')].slice(0, 1).map(s => ({ select: s.title, options: [...s.options].map(o => o.innerText.trim() + ' = ' + o.title) }))`
module.exports = [
  { key: 'Escape' }, { wait: 400 },
  { eval: "const s=window.__tabkit; for (const t of [...s.app.tabs]) t.destroy(); s.cfg.saved=[]; s.cfg.connectOnActivate=true; s.cfg.startupAction='restore'; await s.config.save(); await s.zone.run(() => s.transfer.importText(JSON.stringify({groups:[{name:'G', tabs:[{profile:'poc-auto1', title:'web1'}]}]}))); return s.cfg.saved.length" },
  { click: { js: "[...document.querySelectorAll('button.btn-tab-bar')].pop()" } }, { wait: 1500 },
  { click: { sel: 'a, .nav-link, button', text: 'TabKit' } }, { wait: 1000 },
  { eval: "return 'CHECK 1: general tab has import/export; startup select has tooltips'" },
  { eval: `const r=${root}; return { headings: [...r.querySelectorAll('h5')].map(h=>h.innerText.trim()), buttons: [...r.querySelectorAll('button.btn-secondary')].map(b=>b.innerText.trim()) }` },
  { eval: tips('select') },
  { eval: "return 'CHECK 2: groups tab no longer has import/export; open-mode and connect selects have tooltips'" },
  { click: { sel: 'a.nav-link', text: '탭 그룹' } }, { wait: 700 },
  { eval: `const r=${root}; return { headings: [...r.querySelectorAll('h5')].map(h=>h.innerText.trim()), importButtons: [...r.querySelectorAll('button')].filter(b=>b.innerText.includes('가져오기')).length }` },
  { eval: tips('select.tk-mode') },
  { click: { sel: 'button', text: '탭 편집' } }, { wait: 500 },
  { eval: tips('select.tk-connect') },
  { eval: "return 'CHECK 3: connect tooltip mentions the global switch when it is off'" },
  { eval: `const s=window.__tabkit; s.cfg.connectOnActivate=false; await s.config.save(); document.body.click(); await new Promise(r=>setTimeout(r,500)); return ${root}.querySelector('select.tk-connect').title` },
  { eval: "const s=window.__tabkit; s.cfg.connectOnActivate=true; await s.config.save(); return 'restored'" },
  { key: 'Escape' },
]
