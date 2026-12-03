// 회귀 시나리오 21 (0.6.0): 툴바 우클릭 → 복사, 끊긴 연결 표시와 그룹 단위 다시 연결
// PHASE=setup  : 그룹 G(SSH 2개) 열기, 복사 형식(기본·프로필별) 확인
// PHASE=down   : (테스트 SSH 서버를 끈 뒤) 이름표에 ⚠2, 그룹 메뉴에 다시 연결·닫기 항목
// PHASE=up     : (서버를 다시 켠 뒤) 그룹 메뉴의 다시 연결 → 표시가 사라지는지, 닫기 동작
const phase = process.env.PHASE || 'setup'
const label = { eval: "const l=document.querySelector('#tabkit-overlay .tk-label'); return l ? { text: l.innerText, title: l.title } : null" }
// 시스템 클립보드는 사용자 화면과 공유되므로 setClipboard를 가로채 기록만 한다
// 그룹 첫 탭의 TabKit 우클릭 메뉴에서 끊긴 연결 항목만 본다
const menu = { eval: "const s=window.__tabkit; const items=await s.contextMenu.getItems(s.app.tabs[0], true); return items[0].submenu.map(i=>i.label).filter(l=>l && l.includes('끊긴'))" }
const rightClick = (label) => ({ eval: `const s=window.__tabkit; const t=s.app.tabs[0].getAllTabs()[0]; const bar=t.element.nativeElement.querySelector('terminal-toolbar > .content'); const strong=bar.querySelector(':scope > strong.tk-toolbar-name') ?? [...bar.children].find(e=>e.tagName==='STRONG'); let menu=null; const p=s.toolbarName.platform; const orig=p.popupContextMenu; p.popupContextMenu=(m)=>{ menu=m }; let clip=null; const origSet=p.setClipboard; p.setClipboard=(c)=>{ clip=c.text }; strong.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2 })); p.popupContextMenu=orig; if (!menu) return 'NO MENU'; const item=menu.find(x=>(x.label||'').startsWith(${JSON.stringify(label)})); if (item) item.click(); await new Promise(r=>setTimeout(r,300)); p.setClipboard=origSet; return { labels: menu.map(x=>x.type==='separator' ? '---' : x.label), clipboard: clip }` })
const setup = [
  { key: 'Escape' }, { wait: 400 },
  { eval: "const s=window.__tabkit; for (const t of [...s.app.tabs]) t.destroy(); s.cfg.saved=[]; Object.assign(s.config.store.tabkit.toolbar, { enabled: true, format: '', profileNames: [], copyFormat: '{host}', copyProfileFormats: [] }); await s.config.save(); await s.zone.run(() => s.transfer.importText(JSON.stringify({groups:[{name:'G', tabs:[{profile:'poc-auto1', title:'web1'},{profile:'poc-auto1', title:'web2'}]}]}))); await s.zone.run(() => s.actions.open(s.cfg.saved[0].id)); document.body.click(); await new Promise(r=>setTimeout(r,2000)); for (const t of [...s.app.tabs].reverse()) { s.zone.run(() => s.app.selectTab(t)); await new Promise(r=>setTimeout(r,2500)) } return s.app.tabs.map(t => t.getAllTabs().map(p => p.session?.open))" },
  { eval: "return 'CHECK 1: menu has copy with the default format; copy puts the host in the clipboard'" },
  rightClick('복사'),
  { eval: "return 'CHECK 2: global format user@host:port, then a per-profile rule wins'" },
  { eval: "const s=window.__tabkit; s.config.store.tabkit.toolbar.copyFormat='{user}@{host}:{port}'; await s.config.save(); return 1" },
  rightClick('복사'),
  { eval: "const s=window.__tabkit; const p=s.config.store.profiles.find(x=>x.name==='poc-auto1'); s.config.store.tabkit.toolbar.copyProfileFormats=[{ profileId: p.id, name: 'ssh {user}@{host} -p {port}' }]; await s.config.save(); return 1" },
  rightClick('복사'),
  { eval: "return 'CHECK 3: rename disabled -> menu still offers copy only'" },
  { eval: "const s=window.__tabkit; s.config.store.tabkit.toolbar.enabled=false; await s.config.save(); return 1" },
  rightClick('없음'),
  { eval: "const s=window.__tabkit; s.config.store.tabkit.toolbar.enabled=true; await s.config.save(); return 1" },
  { eval: "return 'CHECK 4: connected -> no badge, no reconnect items'" },
  { wait: 2500 }, label, menu,
]
const down = [
  { eval: "return 'CHECK 5: server down -> badge ⚠2 on the label, reconnect/close items'" },
  { wait: 4500 }, label, menu,
  { eval: "const s=window.__tabkit; s.runtime.toggleCollapsed(s.runtime.groupOf(s.app.tabs[0]).instanceId); await new Promise(r=>setTimeout(r,600)); return document.querySelector('#tabkit-overlay .tk-label').innerText" },
]
const up = [
  { eval: "return 'CHECK 6: server up -> 다시 연결 clears the badge'" },
  { eval: "const s=window.__tabkit; const items=await s.contextMenu.getItems(s.app.tabs[0], true); items[0].submenu.find(i=>(i.label||'').includes('다시 연결')).click(); await new Promise(r=>setTimeout(r,6000)); return s.app.tabs.map(t => t.getAllTabs().map(p => p.session?.open))" },
  { wait: 2500 }, label, menu,
]
module.exports = phase === 'down' ? down : phase === 'up' ? up : setup
