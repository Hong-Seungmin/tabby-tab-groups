// 회귀 시나리오 5b: 그룹 첫 탭의 그룹 안 이동 / 그룹 밖 이동
const r5 = require('./regression-5')
const setupEnd = r5.findIndex(a => a.eval && a.eval.includes("return 'setup'")) + 1
const setup = r5.slice(0, setupEnd)
const st = { eval: "const s=window.__tabkit; return s.app.tabs.map(t => (t.customTitle||t.title).slice(-6) + '<' + (s.groupOf(t)?.name ?? '-') + '>')" }
module.exports = [
  ...setup, st,
  { eval: "return 'CASE B: drag head t1 between t2 and t3 -> expect t2,t1,t3 all in g'" },
  { drag: { from: 0, to: 1, side: 'after' } }, { wait: 1200 }, st,
  { eval: "return 'CASE B2: drag head t2 to the end of group (after t3) -> stays in group'" },
  { drag: { from: 0, to: 2, side: 'after' } }, { wait: 1200 }, st,
  { eval: "return 'CASE C: drag group chip past t4 -> whole group moves after t4'" },
  { drag: { from: 0, to: 3, side: 'after', byChip: true } }, { wait: 1200 }, st,
  { eval: "return 'CASE C2: drag first tab body (not chip) out past the group -> only that tab leaves'" },
  { drag: { from: 1, to: 0, side: 'before' } }, { wait: 1200 }, st,
]
