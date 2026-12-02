import { Injectable } from '@angular/core'
import { HotkeyDescription, HotkeyProvider } from 'tabby-core'

export const SLOT_COUNT = 9
export const HOTKEY_MENU = 'tabkit-menu'
export const HOTKEY_SAVE_ALL = 'tabkit-save-all'
export const HOTKEY_SAVE_GROUP = 'tabkit-save-group'
export const HOTKEY_TOGGLE_COLLAPSE = 'tabkit-toggle-collapse'
export const hotkeySlot = (n: number): string => `tabkit-open-group-${n}`

/**
 * 단축키 (F5). 기본 키는 비워 둔다 — 다른 단축키와 겹치지 않도록 사용자가 Settings → Hotkeys에서 지정한다.
 * 슬롯 n = 저장된 그룹 목록의 n번째 (그룹 관리 화면에서 순서를 바꾸면 슬롯도 바뀐다).
 */
@Injectable()
export class TabKitHotkeyProvider extends HotkeyProvider {
    async provide (): Promise<HotkeyDescription[]> {
        return [
            { id: HOTKEY_MENU, name: 'TabKit: 메뉴 열기' },
            { id: HOTKEY_SAVE_ALL, name: 'TabKit: 모든 탭을 그룹으로 저장' },
            { id: HOTKEY_SAVE_GROUP, name: 'TabKit: 현재 그룹 저장' },
            { id: HOTKEY_TOGGLE_COLLAPSE, name: 'TabKit: 현재 그룹 접기/펼치기' },
            ...Array.from({ length: SLOT_COUNT }, (_, i) => ({
                id: hotkeySlot(i + 1),
                name: `TabKit: ${i + 1}번 그룹 열기`,
            })),
        ]
    }
}

/** ConfigProvider가 hotkeys 기본값을 함께 제공해야 Tabby가 단축키를 인식한다 */
export const HOTKEY_DEFAULTS: Record<string, string[]> = {
    [HOTKEY_MENU]: [],
    [HOTKEY_SAVE_ALL]: [],
    [HOTKEY_SAVE_GROUP]: [],
    [HOTKEY_TOGGLE_COLLAPSE]: [],
    ...Object.fromEntries(Array.from({ length: SLOT_COUNT }, (_, i) => [hotkeySlot(i + 1), []])),
}
