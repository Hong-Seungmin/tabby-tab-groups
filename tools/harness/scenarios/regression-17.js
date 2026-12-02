// 회귀 시나리오 17 (0.5.0): 터미널 툴바 이름 바꾸기 (설정 → TabKit → 툴바)
// SSH 탭(분할 포함) 툴바의 원래 이름(user@host:port)을 형식·프로필 규칙으로 바꾸고, 끄면 원래대로 돌아오는지 본다.
const tb = "return (() => { const s=window.__tabkit; const out=[]; for (const top of s.app.tabs) for (const t of (top.getAllTabs ? top.getAllTabs() : [top])) { const bar0=t.element?.nativeElement?.querySelector('terminal-toolbar'); if (!bar0) continue; const bar=bar0.querySelector(':scope > .content') ?? bar0; const own=bar.querySelector(':scope > strong.tk-toolbar-name'); const orig=[...bar.children].find(e=>e.tagName==='STRONG' && !e.classList.contains('tk-toolbar-name')); out.push((top.customTitle||top.title) + ': ' + (own ? own.textContent : '(orig) ' + orig?.textContent?.trim()) + (orig && getComputedStyle(orig).display==='none' ? ' [orig hidden]' : '')) } return out })()"
const cfg = (patch) => ({ eval: `const s=window.__tabkit; Object.assign(s.config.store.tabkit.toolbar, ${patch}); await s.config.save(); s.toolbarName.queue(); await new Promise(r=>setTimeout(r,500)); ${tb}` })
module.exports = [
  { key: 'Escape' }, { wait: 400 },
  { eval: "const s=window.__tabkit; for (const t of [...s.app.tabs]) t.destroy(); s.cfg.saved=[]; s.config.store.tabkit.toolbar.format=''; s.config.store.tabkit.toolbar.profileNames=[]; s.config.store.tabkit.toolbar.enabled=true; await s.config.save(); await s.zone.run(() => s.transfer.importText(JSON.stringify({groups:[{name:'G', tabs:[{profile:'poc-auto1', title:'web1'},{profile:'poc-auto1', title:'web2'}]}]}))); await s.zone.run(() => s.actions.open(s.cfg.saved[0].id)); document.body.click(); await new Promise(r=>setTimeout(r,2500)); const t=s.app.tabs[0]; s.zone.run(() => s.app.selectTab(t)); await new Promise(r=>setTimeout(r,2500)); await s.zone.run(() => t.splitTab(t.getFocusedTab(), 'r')); await new Promise(r=>setTimeout(r,3000)); return s.app.tabs.map(x=>x.customTitle||x.title)" },
  { eval: "return 'CHECK 1: default (empty format) keeps Tabby original name'" },
  { eval: tb },
  { eval: "return 'CHECK 2: format {name} -> profile name; {title} -> tab name'" },
  cfg("{ format: '{name}' }"),
  cfg("{ format: '{title} - {host}' }"),
  { eval: "return 'CHECK 3: tab rename updates {title}'" },
  { eval: `const s=window.__tabkit; s.zone.run(() => s.app.tabs[1].setTitle ? (s.app.tabs[1].customTitle='api-renamed', s.app.tabs[1].setTitle('api-renamed')) : (s.app.tabs[1].customTitle='api-renamed')); s.toolbarName.queue(); await new Promise(r=>setTimeout(r,500)); ${tb}` },
  { eval: "return 'CHECK 4: per-profile rule wins over the format'" },
  { eval: `const s=window.__tabkit; const p=s.config.store.profiles.find(x=>x.name==='poc-auto1'); s.config.store.tabkit.toolbar.profileNames=[{ profileId: p.id, name: '운영 [{group}]' }]; await s.config.save(); s.toolbarName.queue(); await new Promise(r=>setTimeout(r,500)); ${tb}` },
  { eval: "return 'CHECK 5: disabled -> original names back, nothing hidden'" },
  cfg("{ enabled: false }"),
  cfg("{ enabled: true }"),
  { eval: "return 'CHECK 6: settings toolbar tab renders'" },
  { click: { js: "[...document.querySelectorAll('button.btn-tab-bar')].pop()" } }, { wait: 1500 },
  { click: { sel: 'a, .nav-link, button', text: 'TabKit' } }, { wait: 1000 },
  { click: { sel: 'a.nav-link', text: '툴바' } }, { wait: 700 },
  { eval: "const root=document.querySelector('tabkit-settings'); return { presetOptions: [...root.querySelectorAll('select.tk-preset option')].map(o=>o.innerText.trim()), rules: root.querySelectorAll('select.tk-profile').length, vars: [...root.querySelectorAll('code')].map(c=>c.innerText).filter(t=>t.startsWith('{')), preview: [...root.querySelectorAll('.tk-small')].map(e=>e.innerText).find(t=>t.includes('미리보기')) ?? null }" },
  { key: 'Escape' },
]
