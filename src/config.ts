import { ConfigProvider } from 'tabby-core'
import { HOTKEY_DEFAULTS } from './providers/hotkeys.provider'

/** config.yaml의 `tabkit:` 기본값 (기획서 §6.3) */
export class TabKitConfigProvider extends ConfigProvider {
    defaults = {
        tabkit: {
            saved: [],
            saveGroupsOnExit: true,
            startupAction: 'restore',
            startupGroups: [],
            connectOnActivate: true,
            dragGroupByHead: true,
            closeStrayInstance: true,
            toolbar: {
                enabled: true,
                format: '',
                profileNames: [],
            },
        },
        hotkeys: HOTKEY_DEFAULTS,
    }
    platformDefaults = {}
}
