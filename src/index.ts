import { NgModule } from '@angular/core'
import { CommonModule } from '@angular/common'
import TabbyCoreModule, { CommandProvider, ConfigProvider, HotkeyProvider, TabContextMenuItemProvider, ToolbarButtonProvider } from 'tabby-core'
import { StandbyTabComponent } from './components/standbyTab.component'
import { TabGroupsConfigProvider } from './config'
import { TabGroupsCommandProvider } from './providers/commands.provider'
import { TabGroupsHotkeyProvider } from './providers/hotkeys.provider'
import { TabGroupsContextMenuProvider } from './providers/tabContextMenu.provider'
import { TabGroupsToolbarProvider } from './providers/toolbar.provider'
import { TabGroupsService } from './services/tabGroups.service'

@NgModule({
    imports: [CommonModule, TabbyCoreModule],
    declarations: [StandbyTabComponent],
    providers: [
        { provide: ConfigProvider, useClass: TabGroupsConfigProvider, multi: true },
        { provide: ToolbarButtonProvider, useClass: TabGroupsToolbarProvider, multi: true },
        { provide: TabContextMenuItemProvider, useClass: TabGroupsContextMenuProvider, multi: true },
        { provide: HotkeyProvider, useClass: TabGroupsHotkeyProvider, multi: true },
        { provide: CommandProvider, useExisting: TabGroupsCommandProvider, multi: true },
    ],
})
export default class TabGroupsModule {
    constructor (tabGroups: TabGroupsService) {
        tabGroups.init()
    }
}

export { TabGroupsService, StandbyTabComponent }
