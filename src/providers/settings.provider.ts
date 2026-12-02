import { Injectable } from '@angular/core'
import { SettingsTabProvider } from 'tabby-settings'
import { GroupManagerComponent } from '../components/groupManager.component'

/** Settings → Tab Groups (F4 그룹 관리) */
@Injectable()
export class TabGroupsSettingsTabProvider extends SettingsTabProvider {
    id = 'tab-groups'
    /** Font Awesome 아이콘 이름 */
    icon = 'layer-group'
    title = 'Tab Groups'

    getComponentType (): any {
        return GroupManagerComponent
    }
}
