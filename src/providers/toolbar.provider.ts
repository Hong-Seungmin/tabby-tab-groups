import { Injectable } from '@angular/core'
import { ToolbarButton, ToolbarButtonProvider } from 'tabby-core'
import { GroupActionsService } from '../services/groupActions.service'

export const ICON = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4"><rect x="1.5" y="3.5" width="9" height="7" rx="1"/><path d="M4.5 3.5v-1a1 1 0 0 1 1-1h8a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-3"/><path d="M3 14.5h7"/></svg>`

/** 툴바 버튼 → 빠른 선택 창 (F5) */
@Injectable()
export class TabGroupsToolbarProvider extends ToolbarButtonProvider {
    constructor (private actions: GroupActionsService) {
        super()
    }

    provide (): ToolbarButton[] {
        return [{
            icon: ICON,
            title: 'Tab Groups',
            weight: 5,
            click: () => this.actions.showMenu(),
        }]
    }
}
