// 회귀 시나리오 13 준비 (0.4.3): SSH 탭 2개 그룹 + 로컬 탭. 그룹의 첫 SSH 탭을 분할한다.
// 이어서 node pane-drag.js 로 분할 pane을 탭바로 끌어낸다.
// 기대: 그룹(s1, s2)이 그대로 유지되고, 새 탭은 놓은 자리(맨 끝)에 생긴다 (Tabby가 잘못 옮기는 탭을 바로잡음).
module.exports = [
  { key: 'Escape' }, { wait: 400 },
  { eval: "const s=window.__tabkit; for (const t of [...s.app.tabs]) t.destroy(); s.cfg.saved=[]; await s.config.save(); await s.zone.run(() => s.transfer.importText(JSON.stringify({groups:[{name:'SSH', tabs:[{profile:'poc-auto1', title:'s1'},{profile:'poc-auto1', title:'s2'}]}]}))); await s.zone.run(() => s.actions.open(s.cfg.saved[0].id)); document.body.click(); await new Promise(r=>setTimeout(r,3000)); const btn=[...document.querySelectorAll('button.btn-tab-bar')][0]; btn.click(); await new Promise(r=>setTimeout(r,2000)); return s.app.tabs.map(t=>(t.customTitle||t.title).slice(-6)+'['+t.constructor.name.replace('Component','')+']<'+(s.groupOf(t)?.name??'-')+'>')" },
  { eval: "const s=window.__tabkit; const split=s.app.tabs[0]; s.zone.run(() => s.app.selectTab(split)); document.body.click(); await new Promise(r=>setTimeout(r,2500)); await s.zone.run(() => split.splitTab(split.getFocusedTab(), 'r')); document.body.click(); await new Promise(r=>setTimeout(r,3000)); return { panes: split.getAllTabs().length, tabs: s.app.tabs.map(t=>(t.customTitle||t.title).slice(-6)+'['+t.constructor.name.replace('Component','')+']') }" },
]
