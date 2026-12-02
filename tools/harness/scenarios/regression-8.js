// 회귀 시나리오 8 (0.3.0): 설정 화면
// - 시작할 때 열 그룹: 토글 + 순서
// - Tabby 기본 복원이 켜져 있으면 "시작할 때" 비활성화
// - 이전 세션 기록: 제거 버튼만 (여는 버튼 없음)
// - 색 목록: 항목마다 자기 색
// - 이름·색 변경이 열린 그룹·탭에 바로 반영
const ws = "replace(/\\s+/g, ' ').trim()"
const openSettings = [
  { key: 'Escape' }, { wait: 300 },
  { click: { js: "[...document.querySelectorAll('button.btn-tab-bar')].pop()" } }, { wait: 1500 },
  { click: { sel: 'a, .nav-link, button', text: 'TabKit' } }, { wait: 1200 },
]
const startupRows = "[...document.querySelectorAll('tabkit-settings .tk-startup-groups .tk-row')]"
const rowOf = name => `${startupRows}.find(r => r.querySelector('.tk-grow')?.innerText === '${name}')`
module.exports = [
  { key: 'Escape' }, { wait: 300 },
  { eval: "const s=window.__tabkit; for (const t of [...s.app.tabs]) t.destroy(); s.config.store.recoverTabs=false; s.cfg.saved=[]; s.cfg.startupGroups=[]; s.cfg.startupAction='open-groups'; await s.config.save(); await s.zone.run(() => s.transfer.importText(JSON.stringify({groups:[{name:'A', tabs:[{profile:'poc-auto1'}]},{name:'B', tabs:[{profile:'poc-auto1'},{profile:'poc-user1'}]},{name:'C', tabs:[{profile:'poc-auto1'}]}]}))); await s.zone.run(() => s.actions.open(s.cfg.saved[1].id)); document.body.click(); await new Promise(r=>setTimeout(r,2500)); return s.app.tabs.map(t => (t.customTitle||t.title) + '<' + (s.groupOf(t)?.name ?? '-') + '>')" },
  ...openSettings,
  { eval: "return 'CHECK 1: startup groups - toggles, choose C then A, then drag A above C'" },
  { eval: `return { rows: ${startupRows}.map(r => r.innerText.${ws}), toggles: ${startupRows}.filter(r => r.querySelector('toggle')).length }` },
  { click: { js: `${rowOf('C')}.querySelector('toggle')` } }, { wait: 400 },
  { click: { js: `${rowOf('A')}.querySelector('toggle')` } }, { wait: 400 },
  { eval: "const s=window.__tabkit; return s.cfg.startupGroups.map(id => s.cfg.saved.find(g=>g.id===id).name)" },
  { dragEl: { from: `${rowOf('A')}.querySelector('.tk-handle')`, to: `${rowOf('C')}`, edge: 'top' } }, { wait: 600 },
  { eval: `const s=window.__tabkit; return { order: s.cfg.startupGroups.map(id => s.cfg.saved.find(g=>g.id===id).name), rows: ${startupRows}.map(r => r.innerText.${ws}) }` },
  { eval: "return 'CHECK 2: builtin restore on -> startup controls disabled with notice'" },
  ...require('./check-builtin-disable'),
  { eval: "return 'CHECK 3: history has remove buttons only'" },
  { eval: "const s=window.__tabkit; await s.sessionRestore.saveLastSession('exit'); return s.sessionRestore.listHistory().length" },
  ...openSettings,
  { click: { sel: 'a.nav-link', text: '일반' } }, { wait: 500 },
  { eval: "return { before: window.__tabkit.sessionRestore.listHistory().length, openButtons: [...document.querySelectorAll('tabkit-settings button')].filter(b=>b.innerText.includes('열기')).length }" },
  { click: { js: "[...document.querySelectorAll('tabkit-settings button')].find(b=>b.innerText.trim()==='제거')" } }, { wait: 500 },
  { eval: "return { after: window.__tabkit.sessionRestore.listHistory().length, dom: document.querySelectorAll('tabkit-settings .tk-mono').length }" },
  { eval: "return 'CHECK 4: color options each in its own color'" },
  { click: { sel: 'a.nav-link', text: '탭 그룹' } }, { wait: 600 },
  { eval: "const sel=document.querySelector('tabkit-settings select.tk-color'); return [...sel.options].map(o => o.text + '=' + o.style.color)" },
  { eval: "return 'CHECK 5: rename + recolor group B and its 2nd tab -> open tabs change immediately'" },
  { eval: "const card=[...document.querySelectorAll('tabkit-settings .card')][1]; const inp=card.querySelector('input.tk-name'); inp.value='B-renamed'; inp.dispatchEvent(new Event('change',{bubbles:true})); await new Promise(r=>setTimeout(r,300)); const sel=card.querySelector('select.tk-color'); sel.value=sel.options[0].value; sel.dispatchEvent(new Event('change',{bubbles:true})); await new Promise(r=>setTimeout(r,300)); [...card.querySelectorAll('button')].find(b=>b.innerText.includes('탭 편집')).click(); await new Promise(r=>setTimeout(r,400)); const t=card.querySelectorAll('input.tk-tab-title')[1]; t.value='웹'; t.dispatchEvent(new Event('change',{bubbles:true})); await new Promise(r=>setTimeout(r,300)); const c=card.querySelectorAll('select.tk-tab-color')[1]; c.value=c.options[4].value; c.dispatchEvent(new Event('change',{bubbles:true})); await new Promise(r=>setTimeout(r,400)); return 'edited'" },
  { eval: "const s=window.__tabkit; const g=[...s.groups.values()].find(x=>x.savedGroupId===s.cfg.saved[1].id); const m=s.groupMembers(g.instanceId); return { openGroup: g.name + ' ' + g.color, tab2: (m[1].customTitle||m[1].title) + ' ' + m[1].color, saved: s.cfg.saved[1].name + ' / ' + s.cfg.saved[1].tabs[1].token.tabCustomTitle + ' / ' + s.cfg.saved[1].tabs[1].token.tabColor }" },
  { key: 'Escape' },
]
