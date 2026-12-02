// 회귀 시나리오 15 (0.4.4): 탭바 안에 있는 ng-bootstrap 팝업(툴팁·드롭다운)과의 무한 루프 방지.
// 팝업은 Angular가 안정(onStable)될 때마다 위치를 다시 잡으며 class를 다시 쓴다. 이를 흉내 낸 요소를 탭바 안에 두고
// 탭바 감시가 Angular 변경 감지를 일으키지 않는지(=멈추지 않는지) 확인한다. 기대: 'responsive'
module.exports = [
  { eval: "const s=window.__tabkit; const tabs=document.querySelector('app-root .tabs'); const el=document.createElement('div'); el.id='tk-fake-popper'; el.className='tooltip bs-tooltip-bottom'; tabs.appendChild(el); let n=0; const sub=s.zone.onStable.subscribe(() => Promise.resolve().then(() => { n++; el.className = el.className })); s.zone.run(() => {}); await new Promise(r=>setTimeout(r,1500)); sub.unsubscribe(); el.remove(); return { result: n < 50 ? 'responsive' : 'LOOP', popperUpdates: n }" },
]
