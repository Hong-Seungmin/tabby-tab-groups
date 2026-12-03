import { Injectable } from '@angular/core'
import { NgbModal } from '@ng-bootstrap/ng-bootstrap'
import { AppService, ConfigService, NotificationsService, PromptModalComponent, SelectorService } from 'tabby-core'
import { TabKitConfig, Workspace } from '../models'
import { uid } from '../util'
import { TabKitLogService } from './log.service'
import { SessionRestoreService } from './sessionRestore.service'
import { t } from '../i18n'

/**
 * 작업 공간: 열린 탭과 그룹 전체를 이름 붙여 저장해 두고 다시 여는 기능.
 * 이전 세션 기록(최근 5개, 종료할 때 자동)과 달리 직접 저장하고 지울 때까지 남는다.
 * 저장된 그룹처럼 config.yaml에 들어간다 (비밀번호 제외).
 * 열 때는 지금 탭 뒤에 더하고, 이미 열려 있는 그룹은 건너뛴다 (같은 그룹은 하나만).
 */
@Injectable({ providedIn: 'root' })
export class WorkspaceService {
    constructor (
        private app: AppService,
        private config: ConfigService,
        private selector: SelectorService,
        private ngbModal: NgbModal,
        private notifications: NotificationsService,
        private sessionRestore: SessionRestoreService,
        private logger: TabKitLogService,
    ) { }

    private get cfg (): TabKitConfig {
        return this.config.store.tabkit
    }

    get list (): Workspace[] {
        return this.cfg.workspaces ?? []
    }

    find (id: string): Workspace | undefined {
        return this.list.find(w => w.id === id)
    }

    describe (w: Workspace): string {
        const groups = [...new Set(w.session.groups.map(g => g.name))]
        return t('common.tabs', { count: w.session.tabs.length }) + (groups.length ? ' · ' + t('common.groupsList', { names: groups.join(', ') }) : '')
    }

    /** 지금 상태를 이름을 물어 저장한다. 같은 이름이 있으면 덮어쓸지 묻는다 */
    async saveWithPrompt (suggested = ''): Promise<Workspace | null> {
        if (!this.app.tabs.length) {
            this.notifications.info(t('workspace.nothingToSave'))
            return null
        }
        const name = await this.prompt(t('workspace.namePrompt'), suggested)
        if (!name) {
            return null
        }
        const same = this.list.find(w => w.name === name)
        if (same) {
            const choice = await this.selector.show<string>(t('workspace.exists', { name }), [
                { name: t('common.overwrite'), description: t('workspace.overwriteDesc'), result: 'overwrite', weight: 0 },
                { name: t('common.cancel'), result: 'cancel', weight: 1 },
            ]).catch(() => null)
            if (choice !== 'overwrite') {
                return null
            }
            return this.overwrite(same.id)
        }
        const w: Workspace = { id: uid(), name, savedAt: new Date().toISOString(), session: await this.sessionRestore.captureSession('workspace') }
        this.cfg.workspaces = [...this.list, w]
        await this.config.save()
        this.logger.log('workspace-saved', { name, tabs: w.session.tabs.length })
        this.notifications.info(t('workspace.saved', { name }))
        return w
    }

    /** 저장된 작업 공간을 지금 상태로 바꾼다 */
    async overwrite (id: string): Promise<Workspace | null> {
        const w = this.find(id)
        if (!w) {
            return null
        }
        const updated: Workspace = { ...w, savedAt: new Date().toISOString(), session: await this.sessionRestore.captureSession('workspace') }
        this.cfg.workspaces = this.list.map(x => x.id === id ? updated : x)
        await this.config.save()
        this.logger.log('workspace-overwritten', { name: w.name, tabs: updated.session.tabs.length })
        return updated
    }

    async open (id: string): Promise<void> {
        const w = this.find(id)
        if (!w) {
            return
        }
        this.logger.log('workspace-open', { name: w.name })
        await this.sessionRestore.openSession(w.session)
    }

    async rename (id: string, name: string): Promise<void> {
        name = name.trim()
        if (!name) {
            return
        }
        this.cfg.workspaces = this.list.map(x => x.id === id ? { ...x, name } : x)
        await this.config.save()
    }

    async remove (id: string): Promise<void> {
        this.cfg.workspaces = this.list.filter(x => x.id !== id)
        await this.config.save()
    }

    private async prompt (text: string, value: string): Promise<string | null> {
        const modal = this.ngbModal.open(PromptModalComponent)
        modal.componentInstance.prompt = text
        modal.componentInstance.value = value
        const result = await modal.result.catch(() => null)
        return result?.value?.trim() || null
    }
}
