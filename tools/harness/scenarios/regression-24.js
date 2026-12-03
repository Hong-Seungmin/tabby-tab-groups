// 회귀 시나리오 24 (0.6.0): 툴바 서버 정보 (SSH 실행 채널로 사용자 명령 실행 → 툴바 칩)
// 테스트 SSH 서버(scratchpad/sshsrv)가 exec 요청을 Git sh로 돌린다
const items = [
  { enabled: true, label: '부하', command: 'echo 0.12 0.08 0.01', profileId: '' },
  { enabled: true, label: '여러줄', command: "printf 'a\\nb\\nc\\n'", profileId: '' },
  { enabled: true, label: '따옴표', command: `echo "it's \\"q\\" $((1+2))" | tr a-z A-Z`, profileId: '' },
  { enabled: true, label: '실패', command: 'exit 3', profileId: '' },
  { enabled: true, label: '느림', command: 'sleep 30', profileId: '' },
  { enabled: true, label: '김', command: "printf '%060d' 0", profileId: '' },
  { enabled: true, label: '다른프로필', command: 'echo SHOULD-NOT-SHOW', profileId: 'no-such-profile' },
]
const info = { eval: "const s=window.__tabkit; return s.app.tabs[0].getAllTabs().map(t => { const c=t.element.nativeElement.querySelector('terminal-toolbar > .content'); const b=c.querySelector(':scope > .tk-info'); return b ? { chips: [...b.children].map(x => x.className.replace('tk-chip','').trim() + '|' + x.innerText), overflow: b.classList.contains('tk-overflow'), barHeight: Math.round(c.getBoundingClientRect().height), boxHeight: Math.round(b.getBoundingClientRect().height), boxW: b.clientWidth, scrollW: b.scrollWidth, title: (s.serverInfo.tips.get(b) ?? '').split('\\n').slice(0, 8) } : 'none' })" }
const screen = { eval: "const s=window.__tabkit; const t=s.app.tabs[0].getAllTabs()[0]; const buf=t.frontend?.xterm?.buffer?.active; if (!buf) return 'no buffer'; const out=[]; for (let i=0;i<buf.length;i++){ const l=buf.getLine(i)?.translateToString(true); if (l && l.trim()) out.push(l) } return out.slice(-6)" }
module.exports = [
  { key: 'Escape' }, { wait: 400 },
  { eval: "const s=window.__tabkit; for (const t of [...s.app.tabs]) t.destroy(); s.cfg.saved=[]; s.config.store.tabkit.toolbar.info.enabled=false; await s.config.save(); await s.zone.run(() => s.transfer.importText(JSON.stringify({groups:[{name:'G', tabs:[{profile:'poc-auto1', title:'web1'}]}]}))); await s.zone.run(() => s.actions.open(s.cfg.saved[0].id)); document.body.click(); await new Promise(r=>setTimeout(r,3500)); const t=s.app.tabs[0].getAllTabs()[0]; t.showToolbar?.(); if (typeof t.pinToolbar === 'boolean') t.pinToolbar = true; return { open: t.session?.open, hasClient: typeof t.session?.ssh?.ssh?.openSessionChannel }" },
  screen,
  { eval: "return 'CHECK 1: enable with 7 items (one for another profile) -> chips after the name, single line'" },
  { eval: `const s=window.__tabkit; Object.assign(s.config.store.tabkit.toolbar.info, { enabled: true, interval: 5, timeout: 2, showUptime: false, items: ${JSON.stringify(items)} }); await s.config.save(); await new Promise(r=>setTimeout(r,6000)); return 1` },
  info,
  { eval: "return 'CHECK 1b: narrow toolbar (600px) -> still one line, clipped with fade, name shrinks with ellipsis'" },
  { eval: "const s=window.__tabkit; const t=s.app.tabs[0].getAllTabs()[0]; t.element.nativeElement.querySelector('terminal-toolbar > .content').style.maxWidth='600px'; await new Promise(r=>setTimeout(r,1500)); return 1" },
  info,
  { eval: "const s=window.__tabkit; const t=s.app.tabs[0].getAllTabs()[0]; const c=t.element.nativeElement.querySelector('terminal-toolbar > .content'); return [...c.children].map(e => e.tagName + '.' + [...e.classList].join('.') + ' w=' + Math.round(e.getBoundingClientRect().width))" },
  { eval: "const s=window.__tabkit; const t=s.app.tabs[0].getAllTabs()[0]; t.element.nativeElement.querySelector('terminal-toolbar > .content').style.maxWidth=''; return 1" },
  { eval: "return 'CHECK 2: terminal screen untouched (no command typed)'" },
  screen,
  { eval: "return 'CHECK 3: only 2 items -> no overflow fade'" },
  { eval: `const s=window.__tabkit; s.config.store.tabkit.toolbar.info.items=${JSON.stringify(items.slice(0, 2))}; await s.config.save(); await new Promise(r=>setTimeout(r,3000)); return 1` },
  info,
  { eval: "return 'CHECK 4: refresh again after interval (exec count in log grows)'" },
  { wait: 6000 },
  { eval: "return window.__tabkit.logger.entries.filter(e => e.event === 'server-info-failed').length" },
  { eval: "return 'CHECK 5: disable -> chips removed'" },
  { eval: "const s=window.__tabkit; s.config.store.tabkit.toolbar.info.enabled=false; await s.config.save(); await new Promise(r=>setTimeout(r,800)); return 1" },
  info,
]
