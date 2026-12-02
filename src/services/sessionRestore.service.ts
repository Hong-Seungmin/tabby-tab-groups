import { Injectable } from '@angular/core'
import { debounceTime } from 'rxjs/operators'
import { AppService, ConfigService, NotificationsService } from 'tabby-core'
import { ConnectMode, LastSession, TabGroupsConfig } from '../models'
import { GroupOpenerService } from './groupOpener.service'
import { GroupRuntimeService } from './groupRuntime.service'
import { GroupStoreService } from './groupStore.service'
import { TabGroupsLogService } from './log.service'
import { TabSnapshotService } from './tabSnapshot.service'

const LAST_SESSION_KEY = 'tabGroups.lastSession'
const LAST_SESSION_HISTORY_KEY = 'tabGroups.lastSessionHistory'
const HISTORY_SIZE = 5

/** 세션 복원 (F1): 마지막 세션 자동 저장·기록·시작 시 복원 */
@Injectable({ providedIn: 'root' })
export class SessionRestoreService {
    constructor (
        private app: AppService,
        private config: ConfigService,
        private notifications: NotificationsService,
        private snapshot: TabSnapshotService,
        private runtime: GroupRuntimeService,
        private store: GroupStoreService,
        private opener: GroupOpenerService,
        private logger: TabGroupsLogService,
    ) { }

    private get cfg (): TabGroupsConfig {
        return this.config.store.tabGroups
    }

    init (): void {
        this.app.tabsChanged$.pipe(debounceTime(1500)).subscribe(() => {
            this.saveLastSession('debounced').catch(e => this.logger.log('save-error', String(e)))
        })
        this.config.ready$.toPromise().then(() => setTimeout(() => this.onStartup(), 300))
    }

    private async onStartup (): Promise<void> {
        this.logger.log('startup', { recoverTabs: this.config.store.recoverTabs, restoreLastSession: this.cfg.restoreLastSession })
        if (!this.cfg.restoreLastSession) {
            return
        }
        if (this.config.store.recoverTabs) {
            // 둘 다 켜면 탭이 두 번 열린다. 사용자 설정은 바꾸지 않고 안내만 한다.
            this.notifications.notice('Tab Groups: 내장 "탭 복원"이 켜져 있어 세션 복원을 건너뜁니다. 내장 기능을 끄면 Tab Groups가 복원합니다.')
            return
        }
        await this.restoreLastSession()
    }

    async saveLastSession (reason: string): Promise<void> {
        if (this.app.tabs.length === 0 && reason === 'debounced') {
            return // 모든 탭을 닫은 상태로 덮어쓰지 않는다 (종료 시 저장은 별도)
        }
        const tabs: LastSession['tabs'] = []
        for (const tab of this.app.tabs) {
            const token = await this.snapshot.captureTab(tab, this.cfg.keepScrollback)
            if (token) {
                tabs.push({ token, group: this.runtime.groupIdOf(tab) ?? null })
            }
        }
        const usedGroups = new Set(tabs.map(t => t.group).filter(Boolean))
        const session: LastSession = {
            savedAt: new Date().toISOString(),
            reason,
            tabs,
            groups: [...this.runtime.groups.values()].filter(g => usedGroups.has(g.instanceId)),
            activeIndex: this.app.tabs.indexOf(this.app.activeTab!),
        }
        const json = JSON.stringify(session)
        try {
            const prev = window.localStorage[LAST_SESSION_KEY]
            if (prev && reason !== 'debounced') {
                const history: string[] = JSON.parse(window.localStorage[LAST_SESSION_HISTORY_KEY] ?? '[]')
                history.unshift(prev)
                window.localStorage[LAST_SESSION_HISTORY_KEY] = JSON.stringify(history.slice(0, HISTORY_SIZE))
            }
            window.localStorage[LAST_SESSION_KEY] = json
        } catch (e) {
            this.logger.log('last-session-store-failed', String(e))
        }
        this.logger.log('last-session-saved', { reason, tabs: tabs.length, bytes: json.length })
    }

    async restoreLastSession (): Promise<void> {
        const raw = window.localStorage[LAST_SESSION_KEY]
        if (!raw) {
            return
        }
        const session: LastSession = JSON.parse(raw)
        const idMap = new Map<string, string>()
        for (const g of session.groups) {
            const saved = g.savedGroupId ? this.store.find(g.savedGroupId) : undefined
            const group = this.runtime.createGroup(null, saved?.name ?? g.name, saved?.color ?? g.color)
            group.savedGroupId = saved ? saved.id : null
            idMap.set(g.instanceId, group.instanceId)
        }
        const opened = await this.opener.openItems(session.tabs.map(t => ({
            token: t.token,
            connect: 'on-activate' as ConnectMode,
            group: t.group ? idMap.get(t.group) ?? null : null,
        })))
        this.opener.activateAfterOpen(opened, session.activeIndex)
        this.logger.log('last-session-restored', { tabs: opened.length, groups: session.groups.length })
    }
}
