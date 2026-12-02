import { NgModule } from '@angular/core'
import { CommonModule } from '@angular/common'
import TabbyCoreModule, { ConfigProvider, TabContextMenuItemProvider, ToolbarButtonProvider } from 'tabby-core'
import { StandbyTabComponent } from './standbyTab.component'
import { TabGroupsConfigProvider, TabGroupsContextMenuProvider, TabGroupsToolbarProvider } from './providers'
import { TabGroupsService } from './tabGroups.service'

@NgModule({
    imports: [CommonModule, TabbyCoreModule],
    declarations: [StandbyTabComponent],
    providers: [
        { provide: ConfigProvider, useClass: TabGroupsConfigProvider, multi: true },
        { provide: ToolbarButtonProvider, useClass: TabGroupsToolbarProvider, multi: true },
        { provide: TabContextMenuItemProvider, useClass: TabGroupsContextMenuProvider, multi: true },
    ],
})
export default class TabGroupsModule {
    constructor (tabGroups: TabGroupsService) {
        tabGroups.init()
    }
}

export { TabGroupsService, StandbyTabComponent }
