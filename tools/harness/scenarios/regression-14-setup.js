// 회귀 시나리오 14 준비 (0.4.4): 그룹 A(a1 분할, a2) + 그룹 B(b1, b2). a1의 pane을 B의 b1·b2 사이로 끌어낸다.
// 이어서 PANE_DEST=b-mid node pane-drag.js
// 기대: Tabby가 멈추지 않고, 새 탭은 B 안에 들어가며 A는 그대로 유지된다.
module.exports = [
  { key: 'Escape' }, { wait: 400 },
  { eval: "const s=window.__tabkit; for (const t of [...s.app.tabs]) t.destroy(); s.cfg.saved=[]; await s.config.save(); await s.zone.run(() => s.transfer.importText(JSON.stringify({groups:[{name:'A', tabs:[{profile:'poc-auto1', title:'a1'},{profile:'poc-auto1', title:'a2'}]},{name:'B', tabs:[{profile:'poc-auto1', title:'b1'},{profile:'poc-auto1', title:'b2'}]}]}))); await s.zone.run(() => s.actions.open(s.cfg.saved[0].id)); await new Promise(r=>setTimeout(r,1500)); await s.zone.run(() => s.actions.open(s.cfg.saved[1].id)); document.body.click(); await new Promise(r=>setTimeout(r,3000)); return s.app.tabs.map(t=>(t.customTitle||t.title).slice(-6)+'<'+(s.groupOf(t)?.name??'-')+'>')" },
  { eval: "const s=window.__tabkit; const split=s.app.tabs[0]; s.zone.run(() => s.app.selectTab(split)); document.body.click(); await new Promise(r=>setTimeout(r,2500)); await s.zone.run(() => split.splitTab(split.getFocusedTab(), 'r')); document.body.click(); await new Promise(r=>setTimeout(r,3000)); return { panes: split.getAllTabs().length, tabs: s.app.tabs.map(t=>(t.customTitle||t.title).slice(-6)+'<'+(s.groupOf(t)?.name??'-')+'>') }" },
]
