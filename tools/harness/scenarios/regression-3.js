// 회귀 시나리오 3: 그룹 관리 화면(F4) · 복원 불가 탭(F9) · 프로필 참조 해석(§5.2)
// 사전 조건: tools/ssh-server 실행 중, 테스트용 Tabby가 별도 데스크톱에서 실행 중
const c = require('../common')
const st = { eval: "const s=window.__tabkit; return s.app.tabs.map(t => (t===s.app.activeTab?'*':'') + (t.customTitle||t.title).slice(-12) + '[' + t.constructor.name.replace('Component','') + ']<' + (s.groupOf(t)?.name ?? '-') + '>')" }
const saved = { eval: "const s=window.__tabkit; return s.cfg.saved.map(g => g.name + (g.favorite ? '★' : '') + ':' + g.tabs.length + ':' + (g.openMode||'append'))" }
const text = sel => ({ eval: `return (document.querySelector(${JSON.stringify(sel)})?.innerText || '').replace(/\\s+/g, ' ').slice(0, 600)` })
const setInput = (sel, idx, value) => ({ eval: `const el=document.querySelectorAll(${JSON.stringify(sel)})[${idx}]; el.value=${JSON.stringify(value)}; el.dispatchEvent(new Event('input',{bubbles:true})); el.dispatchEvent(new Event('change',{bubbles:true})); await new Promise(r=>setTimeout(r,500)); return el.value` })
module.exports = [
  { key: 'Escape' }, { wait: 300 }, c.resetTabs,
  { eval: `const s=window.__tabkit;
    const p = JSON.parse(JSON.stringify(s.config.store.profiles.find(x => x.name === 'poc-user1')));
    const stale = JSON.parse(JSON.stringify(p)); stale.options.host = '10.255.255.1'; stale.options.port = 1;
    const split = (child, title) => ({ type: 'app:split-tab', ratios: [1], orientation: 'h', tabCustomTitle: title, children: [child] });
    s.cfg.saved = [
      { id: 'g-a', name: 'alpha', color: '#e5484d', activeIndex: 0, updatedAt: '', tabs: [ { connect: 'on-activate', token: split({ type: 'app:ssh-tab', profile: stale }, 'stale-host') } ] },
      { id: 'g-b', name: 'beta', color: '#46a758', activeIndex: 0, updatedAt: '', tabs: [ { connect: 'immediate', token: { type: 'app:missing-plugin-tab', tabCustomTitle: 'ghost', profile: { name: 'gone' } } } ] },
    ];
    s.cfg.startupAction = 'restore'; await s.config.save(); return 'groups ready'` },
  { eval: "return 'STEP profile resolution: open alpha (stale host 10.255.255.1 saved; current profile is 127.0.0.1)'" },
  { eval: "const s=window.__tabkit; await s.zone.run(() => s.actions.open('g-a')); document.body.click(); await new Promise(r=>setTimeout(r,3000)); return 'opened'" },
  st, { modals: 1 }, { key: 'Escape' }, { wait: 800 }, { key: 'Escape' }, { wait: 500 },
  { eval: "return 'STEP unrestorable: open beta (unknown tab type)'" },
  { eval: "const s=window.__tabkit; await s.zone.run(() => s.actions.open('g-b')); document.body.click(); await new Promise(r=>setTimeout(r,1500)); return 'opened'" },
  st, text('tabkit-unrestorable-tab'),
  { click: { sel: 'tabkit-unrestorable-tab button', text: '다시 시도' } }, { wait: 1000 }, st,
  { eval: "const s=window.__tabkit; const t=s.app.tabs.find(t=>t.constructor.name==='UnrestorableTabComponent'); const tok = await s.captureTab(t,false); return 'token kept: ' + tok.type" },
  { eval: "return 'STEP settings manager'" },
  { click: { js: "[...document.querySelectorAll('button.btn-tab-bar')].pop()" } }, { wait: 1500 },
  { click: { sel: 'a, .nav-link, button', text: 'TabKit' } }, { wait: 1200 },
  text('tabkit-settings'),
  { eval: "const sel=document.querySelector('tabkit-settings select.form-control'); sel.value=sel.options[2].value; sel.dispatchEvent(new Event('change',{bubbles:true})); await new Promise(r=>setTimeout(r,500)); return window.__tabkit.cfg.startupAction" },
  { click: { sel: 'a.nav-link', text: '탭 그룹' } }, { wait: 600 },
  setInput('tabkit-settings input.tk-name', 0, 'alpha-renamed'),
  { click: { js: "document.querySelectorAll('tabkit-settings .card button.btn-link')[0]" } }, { wait: 500 },
  { dragEl: { from: "[...document.querySelectorAll('tabkit-settings .card')][1].querySelector('.tk-handle')", to: "[...document.querySelectorAll('tabkit-settings .card')][0]", edge: 'top' } }, { wait: 500 },
  saved,
  { eval: "return 'STEP startup ask: reload renderer'" },
]
