import { Injectable } from '@angular/core'
import { debounceTime } from 'rxjs/operators'
import { AppService, ConfigService, NotificationsService, SelectorService } from 'tabby-core'
import { ConnectMode, LastSession, TabGroupsConfig } from '../models'
import { GroupOpenerService } from './groupOpener.service'
import { GroupRuntimeService } from './groupRuntime.service'
import { GroupStoreService } from './groupStore.service'
import { TabGroupsLogService } from './log.service'
import { TabOrderService } from './tabOrder.service'
import { TabSnapshotService } from './tabSnapshot.service'

const LAST_SESSION_KEY = 'tabGroups.lastSession'
const LAST_SESSION_HISTORY_KEY = 'tabGroups.lastSessionHistory'
const HISTORY_SIZE = 5

/** 내장 복원 탭과 마지막 세션 탭을 맞춰 보기 위한 키: 탭 종류·프로필 id·이름 (분할 탭은 안쪽 pane까지) */
function matchKey (token: any, loose = false): string {
    if (!token) {
        return ''
    }
    const self = `${token.type}|${token.profile?.id ?? token.profile?.name ?? ''}|${loose ? '' : token.tabCustomTitle ?? ''}`
    return self + '[' + (token.children ?? []).map((c: any) => matchKey(c, loose)).join(',') + ']'
}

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
        private tabOrder: TabOrderService,
    ) { }

    private get cfg (): TabGroupsConfig {
        return this.config.store.tabGroups
    }

    /** 시작 처리가 끝나기 전에는 자동 저장으로 마지막 세션을 덮어쓰지 않는다 */
    private startupDone = false
    /** 시작 시점의 마지막 세션 (Tabby 내장 복원이 탭을 여는 동안 덮어써지기 전에 읽어 둔다) */
    private startupSession: LastSession | null = null

    init (): void {
        this.startupSession = this.readSession(window.localStorage[LAST_SESSION_KEY])
        this.app.tabsChanged$.pipe(debounceTime(1500)).subscribe(() => {
            if (this.startupDone) {
                this.saveLastSession('debounced').catch(e => this.logger.log('save-error', String(e)))
            }
        })
        this.config.ready$.toPromise().then(() => setTimeout(async () => {
            try {
                await this.onStartup()
            } finally {
                this.startupDone = true
            }
        }, 300))
    }

    private async onStartup (): Promise<void> {
        const action = this.cfg.startupAction ?? 'restore'
        this.logger.log('startup', { recoverTabs: this.config.store.recoverTabs, action })
        if (this.config.store.recoverTabs) {
            // Tabby 내장 복원이 탭을 연다. Tab Groups는 탭을 다시 열지 않고(두 번 열림 방지) 그룹만 되살린다.
            await this.regroupAfterBuiltinRestore()
            if (action === 'open-groups') {
                await this.openStartupGroups()
            }
            return
        }
        if (action === 'none') {
            return
        }
        if (action === 'restore') {
            await this.restoreLastSession()
        } else if (action === 'open-groups') {
            await this.openStartupGroups()
        } else if (action === 'ask') {
            await this.askAtStartup()
        }
    }

    private async openStartupGroups (): Promise<void> {
        for (const id of this.cfg.startupGroups ?? []) {
            if (this.store.find(id)) {
                await this.opener.openGroup(id, 'append')
            }
        }
    }

    /**
     * Tabby 내장 "Restore terminal tabs on app start"가 켜져 있을 때.
     * 내장 복원이 연 탭을 마지막 세션의 탭과 순서대로 맞춰 보고(종류·프로필·이름), 맞는 탭에 그룹을 다시 지정한다.
     */
    async regroupAfterBuiltinRestore (): Promise<void> {
        const session = this.startupSession
        if (!session?.groups.length) {
            return
        }
        // 내장 복원은 비동기로 탭을 연다. 탭 수가 멈출 때까지 기다린다 (최대 5초)
        let last = -1
        for (let i = 0; i < 25 && this.app.tabs.length !== last; i++) {
            last = this.app.tabs.length
            await new Promise(r => setTimeout(r, 200))
        }
        const tokens = await Promise.all(this.app.tabs.map(t => this.snapshot.captureTab(t, false)))
        // Tabby 내장 복원 목록은 Tabby가 자체 주기로 저장하므로, 종료 직전에 바꾼 탭 이름이 반영되지 않았을 수 있다.
        // 1차: 종류·프로필·이름으로 맞추고, 2차: 이름을 빼고 맞춘다
        const assignedTo = new Array<string | null>(this.app.tabs.length).fill(null)
        const used = new Set<number>()
        const done = new Set<number>()
        const idMap = new Map<string, string>()
        let matched = 0
        for (const loose of [false, true]) {
            const keys = tokens.map(t => matchKey(t, loose))
            let cursor = 0
            for (const [si, saved] of session.tabs.entries()) {
                if (done.has(si)) {
                    continue
                }
                const key = matchKey(saved.token, loose)
                const found = keys.findIndex((k, idx) => idx >= cursor && !used.has(idx) && k === key)
                if (found < 0) {
                    continue
                }
                cursor = found + 1
                used.add(found)
                done.add(si)
                if (saved.group) {
                    assignedTo[found] = saved.group
                }
            }
        }
        this.app.tabs.forEach((tab, idx) => {
            const savedGroup = assignedTo[idx]
            if (!savedGroup) {
                return
            }
            if (!idMap.has(savedGroup)) {
                const g = session.groups.find(x => x.instanceId === savedGroup)
                const stored = g?.savedGroupId ? this.store.find(g.savedGroupId) : undefined
                const group = this.runtime.createGroup(null, stored?.name ?? g?.name, stored?.color ?? g?.color)
                group.savedGroupId = stored ? stored.id : null
                group.collapsed = !!g?.collapsed
                idMap.set(savedGroup, group.instanceId)
            }
            this.runtime.assign(tab, idMap.get(savedGroup)!)
            matched++
        })
        this.tabOrder.resync()
        this.runtime.normalize()
        this.logger.log('builtin-restore-regrouped', { tabs: this.app.tabs.length, matched, groups: idMap.size })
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
            group.collapsed = !!g.collapsed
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
