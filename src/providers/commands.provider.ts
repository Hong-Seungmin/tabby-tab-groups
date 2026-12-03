import { Injectable } from '@angular/core'
import { Command, CommandContext, CommandProvider } from 'tabby-core'
import { GroupActionsService } from '../services/groupActions.service'
import { GroupStoreService } from '../services/groupStore.service'
import { GroupTransferService } from '../services/groupTransfer.service'
import { WorkspaceService } from '../services/workspace.service'
import { ICON } from './toolbar.provider'

/** 명령 팔레트 (F5): 저장된 그룹마다 "열기" 명령과 저장 명령 */
@Injectable({ providedIn: 'root' })
export class TabKitCommandProvider extends CommandProvider {
    constructor (
        private actions: GroupActionsService,
        private store: GroupStoreService,
        private transfer: GroupTransferService,
        private workspaces: WorkspaceService,
    ) {
        super()
    }

    async provide (_context: CommandContext): Promise<Command[]> {
        const commands: Command[] = this.store.saved.map((s, i) => ({
            id: `tabkit:open-group:${s.id}`,
            label: `TabKit: "${s.name}" 열기`,
            sublabel: `${s.tabs.length}개 탭${i < 9 ? ` · 슬롯 ${i + 1}` : ''}`,
            icon: ICON,
            run: async () => this.actions.open(s.id),
        }))
        for (const w of this.workspaces.list) {
            commands.push({ id: `tabkit:open-workspace:${w.id}`, label: `TabKit: 작업 공간 "${w.name}" 열기`, sublabel: this.workspaces.describe(w), icon: ICON, run: async () => this.workspaces.open(w.id) })
        }
        commands.push(
            { id: 'tabkit:save-workspace', label: 'TabKit: 지금 상태를 작업 공간으로 저장', icon: ICON, run: async () => { await this.workspaces.saveWithPrompt() } },
            { id: 'tabkit:menu', label: 'TabKit: 메뉴 열기', icon: ICON, run: async () => this.actions.showMenu() },
            { id: 'tabkit:save-all', label: 'TabKit: 모든 탭을 그룹으로 저장', icon: ICON, run: async () => { await this.actions.saveWithPrompt('all') } },
            { id: 'tabkit:save-tab', label: 'TabKit: 현재 탭을 그룹으로 저장', icon: ICON, run: async () => { await this.actions.saveWithPrompt('current-tab') } },
            { id: 'tabkit:save-group', label: 'TabKit: 현재 그룹 저장', icon: ICON, run: async () => { await this.actions.saveWithPrompt('current-group') } },
            { id: 'tabkit:from-profile-group', label: 'TabKit: 프로필 그룹으로 그룹 만들기', icon: ICON, run: async () => { await this.transfer.createFromProfileGroup() } },
        )
        return commands
    }
}
