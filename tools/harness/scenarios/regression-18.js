// 회귀 시나리오 18 (0.5.1): 툴바 이름 우클릭 → 이름 바꾸기 (그 자리 입력칸)
// 우클릭 메뉴가 뜨는지, 입력칸에서 Enter/Esc/비우기가 맞게 동작하는지, 분할 pane마다 따로인지,
// 바꾼 이름이 복원 토큰(Tabby 내장 복원·마지막 세션·그룹 저장)에 실려 다시 열 때 유지되는지 본다.
// 네이티브 메뉴는 숨은 데스크톱에서 띄우지 않도록 popupContextMenu를 가로채 항목만 기록하고 직접 누른다.
const tb = "(() => { const s=window.__tabkit; const out=[]; for (const top of s.app.tabs) for (const t of (top.getAllTabs ? top.getAllTabs() : [top])) { const bar0=t.element?.nativeElement?.querySelector('terminal-toolbar'); if (!bar0) continue; const bar=bar0.querySelector(':scope > .content') ?? bar0; const own=bar.querySelector(':scope > strong.tk-toolbar-name'); const orig=[...bar.children].find(e=>e.tagName==='STRONG' && !e.classList.contains('tk-toolbar-name')); out.push((top.customTitle||top.title) + ': ' + (own ? own.textContent : '(orig) ' + orig?.textContent?.trim()) + (t.tkToolbarName ? ' [manual]' : '')) } return out })()"
// pane i(전체 pane 순서)의 툴바 이름을 우클릭하고, 메뉴 항목 label을 누른다
const rightClick = (i, label) => ({ eval: `const s=window.__tabkit; const panes=s.app.tabs.flatMap(t=>t.getAllTabs?t.getAllTabs():[t]); const t=panes[${i}]; const bar=t.element.nativeElement.querySelector('terminal-toolbar > .content'); const strong=bar.querySelector(':scope > strong.tk-toolbar-name') ?? [...bar.children].find(e=>e.tagName==='STRONG'); let menu=null; const orig=s.toolbarName.platform.popupContextMenu; s.toolbarName.platform.popupContextMenu=(m)=>{ menu=m }; strong.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2 })); s.toolbarName.platform.popupContextMenu=orig; if (!menu) return 'NO MENU'; const item=menu.find(x=>x.label===${JSON.stringify(label)}); const labels=menu.map(x=>x.label + (x.enabled===false?'(off)':'')); if (item && item.enabled!==false) item.click(); await new Promise(r=>setTimeout(r,300)); const input=bar.querySelector('input.tk-toolbar-input'); return { labels, input: input ? { value: input.value, focused: document.activeElement===input } : null, revealed: t.element.nativeElement.classList.contains('toolbar-revealed') }` })
module.exports = [
  { key: 'Escape' }, { wait: 400 },
  { eval: "const s=window.__tabkit; for (const t of [...s.app.tabs]) t.destroy(); s.cfg.saved=[]; Object.assign(s.config.store.tabkit.toolbar, { enabled: true, format: '', profileNames: [] }); await s.config.save(); await s.zone.run(() => s.transfer.importText(JSON.stringify({groups:[{name:'G', tabs:[{profile:'poc-auto1', title:'web1'},{profile:'poc-auto1', title:'web2'}]}]}))); await s.zone.run(() => s.actions.open(s.cfg.saved[0].id)); document.body.click(); await new Promise(r=>setTimeout(r,2500)); const t=s.app.tabs[0]; s.zone.run(() => s.app.selectTab(t)); await new Promise(r=>setTimeout(r,2500)); await s.zone.run(() => t.splitTab(t.getFocusedTab(), 'r')); await new Promise(r=>setTimeout(r,3000)); return s.app.tabs.map(x=>x.customTitle||x.title)" },
  { eval: `return ${tb}` },
  { eval: "return 'CHECK 1: right-click shows menu; 이름 바꾸기 opens a focused input, toolbar stays revealed'" },
  rightClick(0, '이름 바꾸기'),
  { eval: "return 'CHECK 2: type + Enter sets the name for pane 0 only'" },
  { type: '내 서버 {host}' }, { key: 'Enter' }, { wait: 400 },
  { eval: `const s=window.__tabkit; return { names: ${tb}, inputLeft: !!document.querySelector('input.tk-toolbar-input'), revealed: s.app.tabs[0].getAllTabs()[0].element.nativeElement.classList.contains('toolbar-revealed') }` },
  { eval: "return 'CHECK 3: Esc cancels'" },
  rightClick(0, '이름 바꾸기'),
  { type: 'SHOULD NOT APPLY' }, { key: 'Escape' }, { wait: 400 },
  { eval: `return ${tb}` },
  { eval: "return 'CHECK 4: split pane 1 gets its own name; menu now offers 이름 되돌리기 on pane 0'" },
  rightClick(1, '이름 바꾸기'),
  { type: 'pane-B' }, { key: 'Enter' }, { wait: 400 },
  { eval: `return ${tb}` },
  { eval: "return 'CHECK 5: recovery token carries names (Tabby built-in, last session, group save)'" },
  { eval: "const s=window.__tabkit; const full=await s.toolbarName.tabRecovery.getFullRecoveryToken(s.app.tabs[0], { includeState: true }); const snap=await s.snapshot.captureTab(s.app.tabs[0]); await s.zone.run(() => s.store.updateFromOpenGroup(s.runtime.groupOf(s.app.tabs[0]).instanceId, 'test')); const saved=s.cfg.saved[0].tabs[0].token; const names=t=>t.type==='app:split-tab' ? t.children.flatMap(names) : [t.tkToolbarName ?? null]; return { builtin: names(full), snapshot: names(snap), savedGroup: names(saved) }" },
  { eval: "return 'CHECK 6: duplicate tab (recoverTab) and reopening the saved group restore the names'" },
  { eval: `const s=window.__tabkit; await s.zone.run(() => s.app.duplicateTab(s.app.tabs[0])); await new Promise(r=>setTimeout(r,3500)); return ${tb}` },
  { eval: `const s=window.__tabkit; for (const t of [...s.app.tabs]) t.destroy(); await new Promise(r=>setTimeout(r,800)); await s.zone.run(() => s.actions.open(s.cfg.saved[0].id)); document.body.click(); await new Promise(r=>setTimeout(r,2000)); for (const t of s.app.tabs) { s.zone.run(() => s.app.selectTab(t)); await new Promise(r=>setTimeout(r,2500)) } return ${tb}` },
  { eval: "return 'CHECK 7: 이름 되돌리기 clears pane 0; empty input clears pane 1'" },
  rightClick(0, '이름 되돌리기'),
  rightClick(1, '이름 바꾸기'),
  { key: 'Backspace' }, { key: 'Enter' }, { wait: 400 },
  { eval: `return ${tb}` },
  { eval: "return 'CHECK 8: Enter on the unchanged automatic name does not pin it; format still applies'" },
  { eval: `const s=window.__tabkit; s.config.store.tabkit.toolbar.format='{name}'; await s.config.save(); s.toolbarName.queue(); await new Promise(r=>setTimeout(r,400)); return ${tb}` },
  rightClick(0, '이름 바꾸기'),
  { key: 'Enter' }, { wait: 400 },
  { eval: `return ${tb}` },
  { eval: "return 'CHECK 9: disabled -> no menu, original names'" },
  { eval: `const s=window.__tabkit; const t=s.app.tabs[0].getAllTabs()[0]; t.tkToolbarName='keep-me'; s.config.store.tabkit.toolbar.enabled=false; await s.config.save(); s.toolbarName.queue(); await new Promise(r=>setTimeout(r,400)); return ${tb}` },
  rightClick(0, '이름 바꾸기'),
  { eval: `const s=window.__tabkit; s.config.store.tabkit.toolbar.enabled=true; s.config.store.tabkit.toolbar.format=''; await s.config.save(); s.toolbarName.queue(); await new Promise(r=>setTimeout(r,400)); return ${tb}` },
]
