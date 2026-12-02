// 회귀 시나리오 3b: 시작 동작 "물어보기" + 그룹 관리 순서 변경
// 사전 조건: 시나리오 3 실행 후 (startupAction = ask), 렌더러를 다시 불러온 직후
const saved = { eval: "const s=window.__tabkit; return s.cfg.saved.map(g => g.name + (g.favorite ? '★' : ''))" }
module.exports = [
  { eval: "return 'STEP startup picker shown?'" },
  { modals: 1 },
  { click: { sel: '.list-group-item', text: '빈 상태로 시작' } }, { wait: 800 },
  { eval: "return 'tabs after empty start: ' + window.__tabkit.app.tabs.length" },
  { eval: "return 'STEP manager reorder'" },
  { click: { js: "[...document.querySelectorAll('button.btn-tab-bar')].pop()" } }, { wait: 1500 },
  { click: { sel: 'a, .nav-link, button', text: 'TabKit' } }, { wait: 1200 },
  { eval: "return 'STEP history list (general tab)'" },
  { eval: "return [...document.querySelectorAll('tabkit-settings .tk-mono')].map(e => e.innerText).slice(0, 5)" },
  { click: { sel: 'a.nav-link', text: '탭 그룹' } }, { wait: 600 },
  { dragEl: { from: "[...document.querySelectorAll('tabkit-settings .card')][1].querySelector('.tk-handle')", to: "[...document.querySelectorAll('tabkit-settings .card')][0]", edge: 'top' } }, { wait: 600 },
  saved,
  { eval: "const s=window.__tabkit; s.cfg.startupAction='restore'; await s.config.save(); return 'reset startup=restore'" },
]
