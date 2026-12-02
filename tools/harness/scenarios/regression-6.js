// 회귀 시나리오 6: 그룹 관리 화면에서 탭 이름·색 변경
module.exports = [
  { key: 'Escape' }, { wait: 300 },
  { eval: "const s=window.__tabkit; s.cfg.saved=[]; await s.config.save(); await s.zone.run(() => s.transfer.importText(JSON.stringify({groups:[{name:'colors', tabs:[{profile:'poc-auto1'},{profile:'poc-user1'}]}]}))); return s.cfg.saved.length" },
  { click: { js: "[...document.querySelectorAll('button.btn-tab-bar')].pop()" } }, { wait: 1500 },
  { click: { sel: 'a, .nav-link, button', text: 'TabKit' } }, { wait: 1200 },
  { click: { sel: 'a.nav-link', text: '탭 그룹' } }, { wait: 600 },
  { click: { js: "[...document.querySelectorAll('tabkit-settings .card button')].find(b => b.innerText.includes('탭 편집'))" } }, { wait: 600 },
  { eval: "const sel=document.querySelectorAll('tabkit-settings select.tk-tab-color')[1]; sel.value=sel.options[3].value; sel.dispatchEvent(new Event('change',{bubbles:true})); await new Promise(r=>setTimeout(r,500)); const inp=document.querySelectorAll('tabkit-settings input.tk-tab-title')[1]; inp.value='웹서버'; inp.dispatchEvent(new Event('input',{bubbles:true})); inp.dispatchEvent(new Event('change',{bubbles:true})); await new Promise(r=>setTimeout(r,500)); return window.__tabkit.cfg.saved[0].tabs.map(t => ({ title: t.token.tabCustomTitle || '', color: t.token.tabColor || '' }))" },
  { eval: "const sel=document.querySelectorAll('tabkit-settings select.tk-tab-color')[1]; sel.value=''; sel.dispatchEvent(new Event('change',{bubbles:true})); await new Promise(r=>setTimeout(r,500)); return window.__tabkit.cfg.saved[0].tabs[1].token.tabColor ?? 'none'" },
]
