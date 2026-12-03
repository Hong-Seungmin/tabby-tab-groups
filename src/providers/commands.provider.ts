import { Injectable } from '@angular/core'
import { Command, CommandContext, CommandProvider } from 'tabby-core'
import { GroupActionsService } from '../services/groupActions.service'
import { GroupStoreService } from '../services/groupStore.service'
import { GroupTransferService } from '../services/groupTransfer.service'
import { WorkspaceService } from '../services/workspace.service'
import { I18nService } from '../services/i18n.service'
import { t } from '../i18n'
import { ICON } from './toolbar.provider'

/** 명령 팔레트 (F5): 저장된 그룹마다 "열기" 명령과 저장 명령 */
@Injectable({ providedIn: 'root' })
export class TabKitCommandProvider extends CommandProvider {
    constructor (
        private actions: GroupActionsService,
        private store: GroupStoreService,
        private transfer: GroupTransferService,
        private workspaces: WorkspaceService,
        _i18n: I18nService,
    ) {
        super()
    }

    async provide (_context: CommandContext): Promise<Command[]> {
        const commands: Command[] = this.store.saved.map((s, i) => ({
            id: `tabkit:open-group:${s.id}`,
            label: t('cmd.openGroup', { name: s.name }),
            sublabel: t('common.tabs', { count: s.tabs.length }) + (i < 9 ? ' · ' + t('menu.slot', { n: i + 1 }) : ''),
            icon: ICON,
            run: async () => this.actions.open(s.id),
        }))
        for (const w of this.workspaces.list) {
            commands.push({ id: `tabkit:open-workspace:${w.id}`, label: t('cmd.openWorkspace', { name: w.name }), sublabel: this.workspaces.describe(w), icon: ICON, run: async () => this.workspaces.open(w.id) })
        }
        commands.push(
            { id: 'tabkit:save-workspace', label: t('cmd.saveWorkspace'), icon: ICON, run: async () => { await this.workspaces.saveWithPrompt() } },
            { id: 'tabkit:menu', label: t('cmd.menu'), icon: ICON, run: async () => this.actions.showMenu() },
            { id: 'tabkit:save-all', label: t('cmd.saveAll'), icon: ICON, run: async () => { await this.actions.saveWithPrompt('all') } },
            { id: 'tabkit:save-tab', label: t('cmd.saveTab'), icon: ICON, run: async () => { await this.actions.saveWithPrompt('current-tab') } },
            { id: 'tabkit:save-group', label: t('cmd.saveGroup'), icon: ICON, run: async () => { await this.actions.saveWithPrompt('current-group') } },
            { id: 'tabkit:from-profile-group', label: t('cmd.fromProfileGroup'), icon: ICON, run: async () => { await this.transfer.createFromProfileGroup() } },
        )
        return commands
    }
}
