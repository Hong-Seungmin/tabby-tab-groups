// 회귀 시나리오 16 (0.4.5): 일반 탭 드래그 중 이름표 표시 · 접힌 그룹을 지나는 탭 이동 · 접힌 그룹 왼쪽에 놓아도 합류하지 않음
const st = { eval: "const s=window.__tabkit; const out=[]; for (const t of s.app.tabs) { const g=s.groupOf(t); const k=g ? g.name + (g.collapsed ? ':C' : '') : (t.customTitle||t.title).slice(-2); if (out[out.length-1] !== k) out.push(k) } return out.join(' | ')" }
const label = name => `[...document.querySelectorAll('#tabkit-overlay .tk-label')].find(l => l.innerText.includes('${name}'))`
const tabX = `[...document.querySelectorAll('app-root .tabs > tab-header')][window.__tabkit.app.tabs.findIndex(t => t.customTitle === 'x')]`
const setup = (collapse) => [
  { key: 'Escape' }, { wait: 400 },
  { eval: `const s=window.__tabkit; for (const t of [...s.app.tabs]) t.destroy(); document.body.click(); await new Promise(r=>setTimeout(r,800)); const btn=[...document.querySelectorAll('button.btn-tab-bar')][0]; for (let i=0; i<16 && s.app.tabs.length<5; i++) { btn.click(); await new Promise(r=>setTimeout(r,1400)) } await new Promise(r=>setTimeout(r,1500)); for (const t of s.app.tabs.slice(5)) t.destroy(); document.body.click(); await new Promise(r=>setTimeout(r,600)); if (s.app.tabs.length !== 5) throw new Error('tabs=' + s.app.tabs.length); s.app.tabs.forEach((t,i)=>{ t.customTitle=['a1','a2','b1','b2','x'][i] }); s.cfg.saved=[]; await s.config.save(); await s.zone.run(() => s.store.saveTabsAsGroup('G1', s.app.tabs.slice(0,2))); await s.zone.run(() => s.store.saveTabsAsGroup('G2', s.app.tabs.slice(2,4))); s.zone.run(() => s.app.selectTab(s.app.tabs[4])); ${collapse ? "for (const g of [...s.groups.values()]) s.zone.run(() => s.runtime.setCollapsed(g.instanceId, true));" : ''} document.body.click(); await new Promise(r=>setTimeout(r,900)); return 'setup'` },
]
module.exports = [
  ...setup(false), st,
  { eval: "return 'CHECK 1: labels stay visible and follow the tabs while a normal tab is dragged'" },
  { dragEl: { from: tabX, to: label('G1'), axis: 'x', midEval: `const l=${label('G2')}; const s=window.__tabkit; const h=s.decorator.headerOf(s.app.tabs.find(t=>t.customTitle==='b1')).getBoundingClientRect(); return { visible: getComputedStyle(l).visibility !== 'hidden' && l.style.display !== 'none', gapToHead: Math.round(h.left - l.getBoundingClientRect().right) }` } }, { wait: 900 }, st,
  ...setup(true), st,
  { eval: "return 'CHECK 2: all groups collapsed - x onto G2 label -> lands before G2 (not inside)'" },
  { dragEl: { from: tabX, to: label('G2'), axis: 'x' } }, { wait: 900 }, st,
  { eval: "return 'CHECK 3: x onto G1 label -> x first'" },
  { dragEl: { from: tabX, to: label('G1'), axis: 'x' } }, { wait: 900 }, st,
  { eval: "return 'CHECK 4: x back right over G1 label -> after G1, still not in a group'" },
  { dragEl: { from: tabX, to: label('G1'), axis: 'x', edge: 'right' } }, { wait: 900 }, st,
  { eval: "return 'CHECK 5: x to the far right past G2'" },
  { dragEl: { from: tabX, to: label('G2'), axis: 'x', edge: 'right' } }, { wait: 900 }, st,
  { eval: "return 'CHECK 6: x dropped just left of collapsed G2 -> not joined'" },
  { dragEl: { from: tabX, to: label('G2'), axis: 'x', edge: 'left' } }, { wait: 900 }, st,
  { eval: "const s=window.__tabkit; return { xGroup: s.groupOf(s.app.tabs.find(t=>t.customTitle==='x'))?.name ?? null, log: (s.logger.entries ?? []).slice(-3) }" },
]
