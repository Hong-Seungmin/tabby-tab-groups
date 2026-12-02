// 회귀 시나리오 3b: 시작 동작 "물어보기" + 그룹 관리 순서 변경
// 사전 조건: 시나리오 3 실행 후 (startupAction = ask), 렌더러를 다시 불러온 직후
const saved = { eval: "const s=window.__tabGroups; return s.cfg.saved.map(g => g.name + (g.favorite ? '★' : ''))" }
module.exports = [
  { eval: "return 'STEP startup picker shown?'" },
  { modals: 1 },
  { click: { sel: '.list-group-item', text: '빈 상태로 시작' } }, { wait: 800 },
  { eval: "return 'tabs after empty start: ' + window.__tabGroups.app.tabs.length" },
  { eval: "return 'STEP manager reorder'" },
  { click: { js: "[...document.querySelectorAll('button.btn-tab-bar')].pop()" } }, { wait: 1500 },
  { click: { sel: 'a, .nav-link, button', text: 'Tab Groups' } }, { wait: 1200 },
  { click: { js: "[...document.querySelectorAll('tab-groups-manager .tg-group')][1].querySelector('button[title=\"위로\"]')" } }, { wait: 600 },
  saved,
  { eval: "return 'STEP history list'" },
  { eval: "return [...document.querySelectorAll('tab-groups-manager .tg-history')].map(e => e.innerText).slice(0, 5)" },
  { eval: "const s=window.__tabGroups; s.cfg.startupAction='restore'; await s.config.save(); return 'reset startup=restore'" },
]
