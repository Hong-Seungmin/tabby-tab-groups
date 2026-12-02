import { NgModule } from '@angular/core'
import { CommonModule } from '@angular/common'
import { FormsModule } from '@angular/forms'
import { SettingsTabProvider } from 'tabby-settings'
import TabbyCoreModule, { CommandProvider, ConfigProvider, HotkeyProvider, TabContextMenuItemProvider, ToolbarButtonProvider } from 'tabby-core'
import { GroupManagerComponent } from './components/groupManager.component'
import { StandbyTabComponent } from './components/standbyTab.component'
import { UnrestorableTabComponent } from './components/unrestorableTab.component'
import { TabGroupsConfigProvider } from './config'
import { TabGroupsCommandProvider } from './providers/commands.provider'
import { TabGroupsHotkeyProvider } from './providers/hotkeys.provider'
import { TabGroupsContextMenuProvider } from './providers/tabContextMenu.provider'
import { TabGroupsSettingsTabProvider } from './providers/settings.provider'
import { TabGroupsToolbarProvider } from './providers/toolbar.provider'
import { TabGroupsService } from './services/tabGroups.service'

@NgModule({
    imports: [CommonModule, FormsModule, TabbyCoreModule],
    declarations: [StandbyTabComponent, UnrestorableTabComponent, GroupManagerComponent],
    providers: [
        { provide: ConfigProvider, useClass: TabGroupsConfigProvider, multi: true },
        { provide: ToolbarButtonProvider, useClass: TabGroupsToolbarProvider, multi: true },
        { provide: TabContextMenuItemProvider, useClass: TabGroupsContextMenuProvider, multi: true },
        { provide: HotkeyProvider, useClass: TabGroupsHotkeyProvider, multi: true },
        { provide: CommandProvider, useExisting: TabGroupsCommandProvider, multi: true },
        { provide: SettingsTabProvider, useClass: TabGroupsSettingsTabProvider, multi: true },
    ],
})
export default class TabGroupsModule {
    constructor (tabGroups: TabGroupsService) {
        tabGroups.init()
    }
}

export { TabGroupsService, StandbyTabComponent }
export { TabStateContributor } from './api'
