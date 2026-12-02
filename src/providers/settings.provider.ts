import { Injectable } from '@angular/core'
import { SettingsTabProvider } from 'tabby-settings'
import { TabKitSettingsComponent } from '../components/settings.component'

/** Settings → TabKit (일반 / 탭 그룹) */
@Injectable()
export class TabKitSettingsTabProvider extends SettingsTabProvider {
    id = 'tabkit'
    /** Font Awesome 아이콘 이름 */
    icon = 'layer-group'
    title = 'TabKit'

    getComponentType (): any {
        return TabKitSettingsComponent
    }
}
