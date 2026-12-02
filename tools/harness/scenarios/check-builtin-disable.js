// 기본 복원(recoverTabs) 켜짐/꺼짐에 따른 "시작할 때" 비활성화 확인. 설정 화면이 열려 있어야 한다 (regression-8에서 사용)
module.exports = [
  { eval: "const s=window.__tabkit; s.config.store.recoverTabs=true; await s.config.save(); return 'on'" },
  { click: { sel: 'a.nav-link', text: '일반' } }, { wait: 600 },
  { eval: "const sel=document.querySelector('tabkit-settings select.form-control'); return { notice: !!document.querySelector('tabkit-settings .alert-info'), selectDisabled: sel.disabled, startupRowsDisabled: document.querySelectorAll('tabkit-settings .tk-disabled').length }" },
  { eval: "const s=window.__tabkit; s.config.store.recoverTabs=false; await s.config.save(); return 'off'" },
  { click: { sel: 'a.nav-link', text: '탭 그룹' } }, { wait: 300 }, { click: { sel: 'a.nav-link', text: '일반' } }, { wait: 600 },
  { eval: "return { notice: !!document.querySelector('tabkit-settings .alert-info'), selectDisabled: document.querySelector('tabkit-settings select.form-control').disabled }" },
]
