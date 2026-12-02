// 회귀 시나리오 11 (0.4.1): 그룹 이동 기준 = 이웃 덩어리 크기의 40%까지 파고들면 자리 바꿈
// 짧은 그룹(S, 탭 1개)과 긴 그룹(L, 탭 4개)을 서로 앞뒤로 옮긴다. 30%에서는 그대로, 50%에서는 바뀌어야 한다.
const st = { eval: "const s=window.__tabkit; const out=[]; for (const t of s.app.tabs) { const g=s.groupOf(t); const k=g ? g.name + (g.collapsed ? ':C' : '') : (t.customTitle||t.title).slice(-2); if (out[out.length-1] !== k) out.push(k) } return out.join(' | ')" }
const label = name => `[...document.querySelectorAll('#tabkit-overlay .tk-label')].find(l => l.innerText.includes('${name}'))`
// 덩어리 범위: 이름표 왼쪽 끝 ~ 마지막으로 보이는 탭 오른쪽 끝
const ext = `const ext = name => { const s=window.__tabkit; const g=[...s.groups.values()].find(x=>x.name===name); const l=s.decorator.labelOf(g.instanceId).getBoundingClientRect(); const hs=s.groupMembers(g.instanceId).map(t=>s.decorator.headerOf(t).getBoundingClientRect()).filter(r=>r.width>0); return { start: l.left, end: Math.max(l.right, ...hs.map(r=>r.right)) } };`
// mover를 target 앞으로: mover 왼쪽 끝을 target 오른쪽 끝에서 ratio만큼 안으로
const toBefore = (mover, target, ratio) => ({ dragEl: { from: label(mover), to: label(mover), axis: 'x', dxEval: `${ext} const m=ext('${mover}'), t=ext('${target}'); return (t.end - (t.end - t.start) * ${ratio}) - m.start` } })
// mover를 target 뒤로: mover 오른쪽 끝을 target 왼쪽 끝에서 ratio만큼 안으로
const toAfter = (mover, target, ratio) => ({ dragEl: { from: label(mover), to: label(mover), axis: 'x', dxEval: `${ext} const m=ext('${mover}'), t=ext('${target}'); return (t.start + (t.end - t.start) * ${ratio}) - m.end` } })
const setup = [
  { key: 'Escape' }, { wait: 400 },
  { eval: "const s=window.__tabkit; for (const t of [...s.app.tabs]) t.destroy(); document.body.click(); await new Promise(r=>setTimeout(r,800)); const btn=[...document.querySelectorAll('button.btn-tab-bar')][0]; for (let i=0; i<16 && s.app.tabs.length<6; i++) { btn.click(); await new Promise(r=>setTimeout(r,1400)) } await new Promise(r=>setTimeout(r,1500)); for (const t of s.app.tabs.slice(6)) t.destroy(); document.body.click(); await new Promise(r=>setTimeout(r,600)); if (s.app.tabs.length !== 6) throw new Error('tabs=' + s.app.tabs.length); s.app.tabs.forEach((t,i)=>{ t.customTitle=['s1','l1','l2','l3','l4','x'][i] }); s.cfg.saved=[]; await s.config.save(); await s.zone.run(() => s.store.saveTabsAsGroup('S', s.app.tabs.slice(0,1))); await s.zone.run(() => s.store.saveTabsAsGroup('L', s.app.tabs.slice(1,5))); document.body.click(); await new Promise(r=>setTimeout(r,900)); return 'setup'" },
]
module.exports = [
  ...setup, st,
  { eval: "return 'CASE 1: long group L -> before short S, only 30% into S -> no move'" },
  toBefore('L', 'S', 0.3), { wait: 800 }, st,
  { eval: "return 'CASE 2: long group L -> before short S, 50% into S -> L moves in front'" },
  toBefore('L', 'S', 0.5), { wait: 800 }, st,
  { eval: "return 'CASE 3: short group S -> before long L, 50% into L -> S moves in front'" },
  toBefore('S', 'L', 0.5), { wait: 800 }, st,
  { eval: "return 'CASE 4: short S -> after long L, 30% -> no move; 50% -> moves behind'" },
  toAfter('S', 'L', 0.3), { wait: 800 }, st,
  toAfter('S', 'L', 0.5), { wait: 800 }, st,
  { eval: "return 'CASE 5: long L -> after x, 50% into x -> moves behind'" },
  { dragEl: { from: label('L'), to: label('L'), axis: 'x', dxEval: `${ext} const m=ext('L'); const s=window.__tabkit; const xr=s.decorator.headerOf(s.app.tabs.find(t=>t.customTitle==='x')).getBoundingClientRect(); return (xr.left + xr.width * 0.5) - m.end` } }, { wait: 800 }, st,
  { eval: "return 'CASE 6: collapsed long L (label only) -> before S, 50% -> moves in front'" },
  { click: { js: label('L') } }, { wait: 700 }, st,
  toBefore('L', 'S', 0.5), { wait: 800 }, st,
]
