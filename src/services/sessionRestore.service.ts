import { Injectable } from '@angular/core'
import { debounceTime } from 'rxjs/operators'
import { AppService, ConfigService, NotificationsService, SelectorService } from 'tabby-core'
import { ConnectMode, LastSession, TabGroupsConfig } from '../models'
import { GroupOpenerService } from './groupOpener.service'
import { GroupRuntimeService } from './groupRuntime.service'
import { GroupStoreService } from './groupStore.service'
import { TabGroupsLogService } from './log.service'
import { TabSnapshotService } from './tabSnapshot.service'

const LAST_SESSION_KEY = 'tabGroups.lastSession'
const LAST_SESSION_HISTORY_KEY = 'tabGroups.lastSessionHistory'
const HISTORY_SIZE = 5

export interface SessionHistoryEntry {
    savedAt: string
    tabCount: number
    groupNames: string[]
}

/** 세션 복원 (F1): 마지막 세션 자동 저장·기록·시작 시 복원 */
@Injectable({ providedIn: 'root' })
export class SessionRestoreService {
    constructor (
        private app: AppService,
        private config: ConfigService,
        private notifications: NotificationsService,
        private selector: SelectorService,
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
        const action = this.cfg.startupAction ?? 'restore'
        this.logger.log('startup', { recoverTabs: this.config.store.recoverTabs, action })
        if (action === 'none') {
            return
        }
        if (this.config.store.recoverTabs && action !== 'open-groups') {
            // 내장 탭 복원과 함께 켜면 탭이 두 번 열린다. 사용자 설정은 바꾸지 않고 안내만 한다.
            this.notifications.notice('Tab Groups: 내장 "탭 복원"(Restore terminal tabs on app start)이 켜져 있어 세션 복원을 건너뜁니다. 내장 기능을 끄면 Tab Groups가 복원합니다.')
            return
        }
        if (action === 'restore') {
            await this.restoreLastSession()
        } else if (action === 'open-groups') {
            for (const id of this.cfg.startupGroups ?? []) {
                if (this.store.find(id)) {
                    await this.opener.openGroup(id, 'append')
                }
            }
        } else if (action === 'ask') {
            await this.askAtStartup()
        }
    }

    /** 시작할 때 묻기: 마지막 세션 / 저장된 그룹 / 빈 상태 */
    private async askAtStartup (): Promise<void> {
        const last = this.readSession(window.localStorage[LAST_SESSION_KEY])
        const options: { name: string, description?: string, group?: string, color?: string, weight?: number, callback: () => void }[] = []
        if (last) {
            options.push({
                name: '마지막 세션 복원',
                description: this.describe(last),
                weight: -20,
                callback: () => this.restoreLastSession(),
            })
        }
        for (const s of this.store.saved) {
            options.push({
                name: s.name,
                description: `${s.tabs.length}개 탭`,
                group: '그룹 열기',
                color: s.color,
                callback: () => this.opener.openGroup(s.id, 'append'),
            })
        }
        options.push({ name: '빈 상태로 시작', weight: 20, callback: () => null })
        await this.selector.show('Tab Groups: 무엇을 열까요?', options).catch(() => null)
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

    private readSession (raw: string | undefined): LastSession | null {
        try {
            return raw ? JSON.parse(raw) : null
        } catch {
            return null
        }
    }

    private describe (session: LastSession): string {
        const names = session.groups.map(g => g.name)
        return `${session.tabs.length}개 탭${names.length ? ' · 그룹 ' + names.join(', ') : ''}`
    }

    listHistory (): SessionHistoryEntry[] {
        let list: string[] = []
        try {
            list = JSON.parse(window.localStorage[LAST_SESSION_HISTORY_KEY] ?? '[]')
        } catch { }
        return list.map(raw => this.readSession(raw)).filter(Boolean).map(s => ({
            savedAt: s!.savedAt,
            tabCount: s!.tabs.length,
            groupNames: s!.groups.map(g => g.name),
        }))
    }

    /** 기록에 있는 세션을 지금 탭 뒤에 연다 */
    async restoreFromHistory (index: number): Promise<void> {
        const list: string[] = JSON.parse(window.localStorage[LAST_SESSION_HISTORY_KEY] ?? '[]')
        const session = this.readSession(list[index])
        if (session) {
            await this.openSession(session)
        }
    }

    async restoreLastSession (): Promise<void> {
        const session = this.readSession(window.localStorage[LAST_SESSION_KEY])
        if (session) {
            await this.openSession(session)
        }
    }

    private async openSession (session: LastSession): Promise<void> {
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
