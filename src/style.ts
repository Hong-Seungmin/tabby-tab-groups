/**
 * 탭바 그룹 표시.
 * - 그룹 탭: 그룹 색 상단 막대 + 옅은 배경, 그룹 양 끝 간격
 * - 그룹 이름표: 첫 탭 왼쪽에 자리를 따로 차지한다 (탭 제목과 겹치지 않음).
 *   클릭하면 접기/펼치기, 끌면 그룹 전체 이동.
 */
export const GROUP_STYLE = `
app-root .tabs > tab-header.tg-in-group {
    position: relative;
    box-shadow: inset 0 3px 0 var(--tg-color);
    background-image: linear-gradient(to bottom, color-mix(in srgb, var(--tg-color) 14%, transparent), transparent 70%);
}
app-root .tabs > tab-header.tg-group-start {
    margin-left: 6px;
    border-top-left-radius: 6px;
    /* 이름표 너비만큼 탭 내용을 오른쪽으로 민다 */
    padding-left: var(--tg-chip-w, 0px) !important;
}
app-root .tabs > tab-header.tg-group-end {
    margin-right: 6px;
    border-top-right-radius: 6px;
}
/* 접힌 그룹의 숨겨진 탭 */
app-root .tabs > tab-header.tg-hidden {
    display: none !important;
}
app-root .tabs > tab-header > .tg-chip {
    position: absolute;
    left: 0;
    top: 3px;
    bottom: 0;
    display: flex;
    align-items: center;
    gap: 4px;
    max-width: 160px;
    padding: 0 9px;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
    font-size: 11px;
    font-weight: 600;
    letter-spacing: .2px;
    color: #111;
    background: var(--tg-color);
    border-top-left-radius: 6px;
    border-bottom-right-radius: 6px;
    z-index: 3;
    cursor: pointer;
    user-select: none;
}
app-root .tabs > tab-header > .tg-chip:hover {
    filter: brightness(1.12);
}
app-root .tabs > tab-header > .tg-chip .tg-chip-arrow {
    font-size: 9px;
    opacity: .75;
}
/* 접힌 그룹: 첫 탭 자리에 이름표만 남긴다 (탭 제목·번호·닫기 버튼 숨김) */
app-root .tabs > tab-header.tg-collapsed {
    flex: 0 0 auto !important;
    width: var(--tg-chip-w) !important;
    min-width: var(--tg-chip-w) !important;
    max-width: var(--tg-chip-w) !important;
    padding: 0 !important;
    margin-right: 6px;
    border-radius: 6px 6px 0 0;
    overflow: hidden;
}
app-root .tabs > tab-header.tg-collapsed > *:not(.tg-chip) {
    display: none !important;
}
app-root .tabs > tab-header.tg-collapsed > .tg-chip {
    border-bottom-right-radius: 0;
    border-top-right-radius: 6px;
}
`
