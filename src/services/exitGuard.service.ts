import { Injectable } from '@angular/core'
import { AppService, ConfigService } from 'tabby-core'
import { TabKitConfig } from '../models'
import { GroupRuntimeService } from './groupRuntime.service'
import { GroupStoreService } from './groupStore.service'
import { TabKitLogService } from './log.service'
import { SessionRestoreService } from './sessionRestore.service'

/**
 * 종료 직전 저장 (F1 마지막 세션, F10 종료 시 그룹 저장).
 * 창 닫기 버튼·메뉴 종료가 모두 AppService.closeWindow()를 지나므로 그 앞에서 저장한다.
 */
@Injectable({ providedIn: 'root' })
export class ExitGuardService {
    private installed = false

    constructor (
        private app: AppService,
        private config: ConfigService,
        private runtime: GroupRuntimeService,
        private store: GroupStoreService,
        private sessionRestore: SessionRestoreService,
        private logger: TabKitLogService,
    ) { }

    private get cfg (): TabKitConfig {
        return this.config.store.tabkit
    }

    install (): void {
        if (this.installed) {
            return
        }
        this.installed = true
        const app: any = this.app
        const original = app.closeWindow.bind(app)
        app.closeWindow = async () => {
            try {
                await this.beforeExit()
            } catch (e) {
                console.error('[tabkit] exit save failed', e)
            }
            return original()
        }
    }

    async beforeExit (): Promise<void> {
        this.logger.log('before-exit', { saveGroupsOnExit: this.cfg.saveGroupsOnExit })
        await this.sessionRestore.saveLastSession('exit')
        if (this.cfg.saveGroupsOnExit) {
            for (const id of this.runtime.groups.keys()) {
                await this.store.updateFromOpenGroup(id, 'exit')
            }
        }
    }
}
