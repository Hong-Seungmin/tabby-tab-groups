import { ConfigProvider } from 'tabby-core'
import { HOTKEY_DEFAULTS } from './providers/hotkeys.provider'

/** config.yaml의 `tabGroups:` 기본값 (기획서 §6.3) */
export class TabGroupsConfigProvider extends ConfigProvider {
    defaults = {
        tabGroups: {
            saved: [],
            saveGroupsOnExit: true,
            restoreLastSession: true,
            connectOnActivate: true,
            dragGroupByHead: true,
            keepScrollback: false,
        },
        hotkeys: HOTKEY_DEFAULTS,
    }
    platformDefaults = {}
}
