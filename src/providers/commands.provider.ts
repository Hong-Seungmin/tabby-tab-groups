import { Injectable } from '@angular/core'
import { Command, CommandContext, CommandProvider } from 'tabby-core'
import { GroupActionsService } from '../services/groupActions.service'
import { GroupStoreService } from '../services/groupStore.service'
import { GroupTransferService } from '../services/groupTransfer.service'
import { ICON } from './toolbar.provider'

/** 명령 팔레트 (F5): 저장된 그룹마다 "열기" 명령과 저장 명령 */
@Injectable({ providedIn: 'root' })
export class TabGroupsCommandProvider extends CommandProvider {
    constructor (
        private actions: GroupActionsService,
        private store: GroupStoreService,
        private transfer: GroupTransferService,
    ) {
        super()
    }

    async provide (_context: CommandContext): Promise<Command[]> {
        const commands: Command[] = this.store.saved.map((s, i) => ({
            id: `tab-groups:open:${s.id}`,
            label: `Tab Groups: "${s.name}" 열기`,
            sublabel: `${s.tabs.length}개 탭${i < 9 ? ` · 슬롯 ${i + 1}` : ''}`,
            icon: ICON,
            run: async () => this.actions.open(s.id),
        }))
        commands.push(
            { id: 'tab-groups:menu', label: 'Tab Groups: 메뉴 열기', icon: ICON, run: async () => this.actions.showMenu() },
            { id: 'tab-groups:save-all', label: 'Tab Groups: 모든 탭을 그룹으로 저장', icon: ICON, run: async () => { await this.actions.saveWithPrompt('all') } },
            { id: 'tab-groups:save-tab', label: 'Tab Groups: 현재 탭을 그룹으로 저장', icon: ICON, run: async () => { await this.actions.saveWithPrompt('current-tab') } },
            { id: 'tab-groups:save-group', label: 'Tab Groups: 현재 그룹 저장', icon: ICON, run: async () => { await this.actions.saveWithPrompt('current-group') } },
            { id: 'tab-groups:from-profile-group', label: 'Tab Groups: 프로필 그룹으로 그룹 만들기', icon: ICON, run: async () => { await this.transfer.createFromProfileGroup() } },
        )
        return commands
    }
}
