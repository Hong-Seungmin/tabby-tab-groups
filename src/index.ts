import { NgModule } from '@angular/core'
import { CommonModule } from '@angular/common'
import { FormsModule } from '@angular/forms'
import { SettingsTabProvider } from 'tabby-settings'
import TabbyCoreModule, { CommandProvider, ConfigProvider, HotkeyProvider, TabContextMenuItemProvider, ToolbarButtonProvider } from 'tabby-core'
import { TabKitSettingsComponent } from './components/settings.component'
import { StandbyTabComponent } from './components/standbyTab.component'
import { UnrestorableTabComponent } from './components/unrestorableTab.component'
import { TabKitConfigProvider } from './config'
import { TabKitCommandProvider } from './providers/commands.provider'
import { TabKitHotkeyProvider } from './providers/hotkeys.provider'
import { TabKitContextMenuProvider } from './providers/tabContextMenu.provider'
import { TabKitSettingsTabProvider } from './providers/settings.provider'
import { TabKitToolbarProvider } from './providers/toolbar.provider'
import { TabKitService } from './services/tabkit.service'

@NgModule({
    imports: [CommonModule, FormsModule, TabbyCoreModule],
    declarations: [StandbyTabComponent, UnrestorableTabComponent, TabKitSettingsComponent],
    providers: [
        { provide: ConfigProvider, useClass: TabKitConfigProvider, multi: true },
        { provide: ToolbarButtonProvider, useClass: TabKitToolbarProvider, multi: true },
        { provide: TabContextMenuItemProvider, useExisting: TabKitContextMenuProvider, multi: true },
        { provide: HotkeyProvider, useClass: TabKitHotkeyProvider, multi: true },
        { provide: CommandProvider, useExisting: TabKitCommandProvider, multi: true },
        { provide: SettingsTabProvider, useClass: TabKitSettingsTabProvider, multi: true },
    ],
})
export default class TabKitModule {
    constructor (tabkit: TabKitService) {
        tabkit.init()
    }
}

export { TabKitService, StandbyTabComponent }
export { TabStateContributor } from './api'
