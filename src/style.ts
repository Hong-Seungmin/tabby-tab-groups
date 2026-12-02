/** 탭바 그룹 표시: 그룹 색 상단 막대 + 그룹 첫 탭에 이름표(클릭하면 접기/펼치기) + 그룹 경계 간격 */
export const GROUP_STYLE = `
app-root .tabs > tab-header.tg-in-group {
    position: relative;
    box-shadow: inset 0 3px 0 var(--tg-color);
    background-image: linear-gradient(to bottom, color-mix(in srgb, var(--tg-color) 14%, transparent), transparent 70%);
}
app-root .tabs > tab-header.tg-group-start {
    margin-left: 6px;
    border-top-left-radius: 6px;
}
app-root .tabs > tab-header.tg-group-end {
    margin-right: 6px;
    border-top-right-radius: 6px;
}
/* 접힌 그룹의 숨겨진 탭 */
app-root .tabs > tab-header.tg-hidden {
    display: none !important;
}
/* 그룹 이름표: 그룹 첫 탭 왼쪽 위. 클릭하면 접기/펼치기 */
app-root .tabs > tab-header > .tg-chip {
    position: absolute;
    top: 0;
    left: 0;
    max-width: 90%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    padding: 0 6px;
    font-size: 9px;
    line-height: 13px;
    font-weight: bold;
    color: #111;
    background: var(--tg-color);
    border-bottom-right-radius: 4px;
    z-index: 3;
    cursor: pointer;
    user-select: none;
}
app-root .tabs > tab-header > .tg-chip:hover {
    filter: brightness(1.15);
}
app-root .tabs > tab-header.tg-collapsed {
    border-top-right-radius: 6px;
    margin-right: 6px;
}
`
