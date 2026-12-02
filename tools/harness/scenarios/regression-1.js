// 회귀 시나리오 1: 그룹 열기 → 대기 탭 → 활성화 연결 → 그룹 이동 → 합류 → 종료 저장
// 사전 조건: tools/ssh-server 실행 중, 테스트용 Tabby가 별도 데스크톱에서 CDP 포트로 실행 중
// 실행: node tools/harness/ui.js tools/harness/scenarios/regression-1.js
const c = require('../common')
const st = { eval: "const s=window.__tabkit; return s.app.tabs.map(t => (t===s.app.activeTab?'*':'') + (t.customTitle||t.title).slice(0,12) + '[' + t.constructor.name.replace('Component','') + ']<' + (s.groupOf(t)?.name ?? '-') + '>')" }
module.exports = [
  { key: 'Escape' }, { wait: 300 }, c.resetTabs,
  { eval: `const s=window.__tabkit;
    const profs = JSON.parse(JSON.stringify(s.config.store.profiles)).filter(p => p.name.startsWith('poc-'));
    const pick = n => profs.find(p => p.name === n);
    const tab = (p, title, color) => ({ connect: 'on-activate', token: { type: 'app:split-tab', ratios: [1], orientation: 'h', tabCustomTitle: title, tabColor: color, children: [{ type: 'app:ssh-tab', profile: p }] } });
    s.cfg.saved = [{ id: 'reg-ops', name: 'ops', color: '#0090ff', activeIndex: 0, updatedAt: '', tabs: [ tab(pick('poc-user1'), 'A-user1', '#e5484d'), tab(pick('poc-user2'), 'B-user2', '#46a758'), tab(pick('poc-auto1'), 'C-auto1', '#ffc53d') ] }];
    s.cfg.connectOnActivate = true; s.cfg.saveGroupsOnExit = true; await s.config.save(); s.debugLog.length = 0; return 'saved group ready'` },
  { click: c.toolbar }, { wait: 800 }, { click: { sel: '.list-group-item', text: 'ops' } }, { wait: 3000 },
  { eval: "return 'STEP open: expect A=SplitTab active, B/C=StandbyTab, all in ops'" }, st, { modals: 1 },
  { key: 'Escape' }, { wait: 600 }, { key: 'Escape' }, { wait: 600 },
  { click: { js: "document.querySelectorAll('app-root .tabs > tab-header')[2]" } }, { wait: 2500 },
  { eval: "return 'STEP activate C (auto1): expect SplitTab, no modal'" }, st, { modals: 1 },
  { click: { js: "[...document.querySelectorAll('button.btn-tab-bar')][0]" } }, { wait: 2500 },
  { eval: "return 'STEP new local tab: expect appended outside group'" }, st,
  { drag: { from: 0, to: 3, side: 'after', byChip: true } }, { wait: 1200 },
  { eval: "return 'STEP drag group chip after local: expect local first, then A,B,C in ops'" }, st,
  { drag: { from: 0, to: 2, side: 'after' } }, { wait: 1200 },
  { eval: "return 'STEP drag local into middle: expect local joins ops'" }, st,
  { eval: "return window.__tabkit.debugLog.filter(x => /group|standby/.test(x.event)).map(x => x.event + ' ' + JSON.stringify(x.detail))" },
]
