import { Injectable } from '@angular/core'
import { HotkeyDescription, HotkeyProvider } from 'tabby-core'
import { t } from '../i18n'
import { I18nService } from '../services/i18n.service'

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
    /** 언어를 먼저 정해 두기 위해 받는다 (단축키 이름은 Tabby 시작 때 한 번 읽힌다) */
    constructor (_i18n: I18nService) {
        super()
    }

    async provide (): Promise<HotkeyDescription[]> {
        return [
            { id: HOTKEY_MENU, name: t('cmd.menu') },
            { id: HOTKEY_SAVE_ALL, name: t('cmd.saveAll') },
            { id: HOTKEY_SAVE_GROUP, name: t('cmd.saveGroup') },
            { id: HOTKEY_TOGGLE_COLLAPSE, name: t('hotkey.toggleCollapse') },
            ...Array.from({ length: SLOT_COUNT }, (_, i) => ({
                id: hotkeySlot(i + 1),
                name: t('hotkey.openSlot', { n: i + 1 }),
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
