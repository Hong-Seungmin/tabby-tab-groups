import { Injectable } from '@angular/core'
import { debounceTime } from 'rxjs/operators'
import { AppService, ConfigService, NotificationsService, SelectorService } from 'tabby-core'
import { ConnectMode, LastSession, TabKitConfig } from '../models'
import { AutoGroupService } from './autoGroup.service'
import { GroupOpenerService } from './groupOpener.service'
import { GroupRuntimeService } from './groupRuntime.service'
import { GroupStoreService } from './groupStore.service'
import { TabKitLogService } from './log.service'
import { TabOrderService } from './tabOrder.service'
import { TabSnapshotService } from './tabSnapshot.service'
import { t } from '../i18n'

const LAST_SESSION_KEY = 'tabkit.lastSession'
const LAST_SESSION_HISTORY_KEY = 'tabkit.lastSessionHistory'
const HISTORY_SIZE = 5

/** 2026-12-02 13:45 */
export function formatTime (iso: string): string {
    const d = new Date(iso)
    const p = (n: number) => String(n).padStart(2, '0')
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}

/** 세션 기록 중복 판단용: 탭 구성(종류·프로필·이름)과 그룹 이름 */
function sessionSignature (session: LastSession): string {
    const groupName = (id: string | null) => session.groups.find(g => g.instanceId === id)?.name ?? ''
    return session.tabs.map(t => matchKey(t.token) + '@' + groupName(t.group)).join('|')
}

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
        private logger: TabKitLogService,
        private tabOrder: TabOrderService,
        private autoGroup: AutoGroupService,
    ) { }

    private get cfg (): TabKitConfig {
        return this.config.store.tabkit
    }

    /** 시작 처리가 끝나기 전에는 자동 저장으로 마지막 세션을 덮어쓰지 않는다 */
    private startupDone = false
    /** 시작 시점의 마지막 세션 (Tabby 내장 복원이 탭을 여는 동안 덮어써지기 전에 읽어 둔다) */
    private startupSession: LastSession | null = null

    init (ready: Promise<unknown> = Promise.resolve()): void {
        this.startupSession = this.readSession(window.localStorage[LAST_SESSION_KEY])
        this.app.tabsChanged$.pipe(debounceTime(1500)).subscribe(() => {
            if (this.startupDone) {
                this.saveLastSession('debounced').catch(e => this.logger.log('save-error', String(e)))
            }
        })
        this.config.ready$.toPromise().then(() => setTimeout(async () => {
            try {
                await ready
                await this.onStartup()
            } finally {
                this.startupDone = true
                this.autoGroup.ready = true
            }
        }, 300))
    }

    private async onStartup (): Promise<void> {
        const action = this.cfg.startupAction ?? 'restore'
        this.logger.log('startup', { recoverTabs: this.config.store.recoverTabs, action })
        if (this.config.store.recoverTabs) {
            // Tabby 내장 복원이 탭을 연다. TabKit은 탭을 다시 열지 않고(두 번 열림 방지) 그룹만 되살린다.
            // "시작할 때" 동작은 쓰지 않는다 (두 기능이 함께 탭을 열면 꼬인다). 설정 화면에서도 비활성화해 보여 준다
            await this.regroupAfterBuiltinRestore()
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
                await this.opener.openGroup(id)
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
        const tokens = await Promise.all(this.app.tabs.map(t => this.snapshot.captureTab(t)))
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
                name: t('startup.restoreLast'),
                description: this.describe(last),
                weight: -20,
                callback: () => this.restoreLastSession(),
            })
        }
        for (const s of this.store.saved) {
            options.push({
                name: s.name,
                description: t('common.tabs', { count: s.tabs.length }),
                group: t('menu.openGroup'),
                color: s.color,
                callback: () => this.opener.openGroup(s.id),
            })
        }
        this.listHistory().forEach((h, k) => {
            options.push({
                name: t('menu.previousSession', { time: formatTime(h.savedAt) }),
                description: t('common.tabs', { count: h.tabCount }) + (h.groupNames.length ? ' · ' + t('common.groupsList', { names: h.groupNames.join(', ') }) : ''),
                group: t('startup.previousSessions'),
                weight: 10 + k,
                callback: () => this.restoreFromHistory(k),
            })
        })
        for (const w of this.cfg.workspaces ?? []) {
            options.push({
                name: w.name,
                description: t('common.tabs', { count: w.session.tabs.length }),
                group: t('common.workspaces'),
                weight: 5,
                callback: () => this.openSession(w.session),
            })
        }
        options.push({ name: t('startup.startEmpty'), weight: 30, callback: () => null })
        await this.selector.show(t('startup.prompt'), options).catch(() => null)
    }

    async saveLastSession (reason: string): Promise<void> {
        if (this.app.tabs.length === 0 && reason === 'debounced') {
            return // 모든 탭을 닫은 상태로 덮어쓰지 않는다 (종료 시 저장은 별도)
        }
        const session = await this.captureSession(reason)
        const tabs = session.tabs
        const json = JSON.stringify(session)
        try {
            window.localStorage[LAST_SESSION_KEY] = json
            if (reason === 'exit') {
                this.pushHistory(session)
            }
        } catch (e) {
            this.logger.log('last-session-store-failed', String(e))
        }
        this.logger.log('last-session-saved', { reason, tabs: tabs.length, bytes: json.length })
    }

    /** 지금 열린 탭과 그룹 전체 (마지막 세션·작업 공간에 쓴다) */
    async captureSession (reason: string): Promise<LastSession> {
        const tabs: LastSession['tabs'] = []
        for (const tab of this.app.tabs) {
            const token = await this.snapshot.captureTab(tab)
            if (token) {
                tabs.push({ token, group: this.runtime.groupIdOf(tab) ?? null })
            }
        }
        const usedGroups = new Set(tabs.map(t => t.group).filter(Boolean))
        return {
            savedAt: new Date().toISOString(),
            reason,
            tabs,
            groups: [...this.runtime.groups.values()].filter(g => usedGroups.has(g.instanceId)).map(g => ({ ...g })),
            activeIndex: this.app.tabs.indexOf(this.app.activeTab!),
        }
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
        return t('common.tabs', { count: session.tabs.length }) + (names.length ? ' · ' + t('common.groupsList', { names: names.join(', ') }) : '')
    }

    private readHistory (): LastSession[] {
        try {
            const list: string[] = JSON.parse(window.localStorage[LAST_SESSION_HISTORY_KEY] ?? '[]')
            return list.map(raw => this.readSession(raw)).filter(Boolean) as LastSession[]
        } catch {
            return []
        }
    }

    private writeHistory (list: LastSession[]): void {
        window.localStorage[LAST_SESSION_HISTORY_KEY] = JSON.stringify(list.slice(0, HISTORY_SIZE).map(x => JSON.stringify(x)))
    }

    /**
     * 종료 시점의 세션을 기록에 넣는다. 같은 상태(탭 구성·그룹)의 기록이 이미 있으면
     * 새로 쌓지 않고 그 기록을 최신 내용·시각으로 바꿔 맨 위로 올린다.
     */
    private pushHistory (session: LastSession): void {
        // 같은 상태는 하나만 남긴다 (새 기록이 맨 위)
        const seen = new Set<string>()
        const list = [session, ...this.readHistory()].filter(x => {
            const sig = sessionSignature(x)
            if (seen.has(sig)) {
                return false
            }
            seen.add(sig)
            return true
        })
        this.writeHistory(list)
    }

    listHistory (): SessionHistoryEntry[] {
        return this.readHistory().map(s => ({
            savedAt: s.savedAt,
            tabCount: s.tabs.length,
            groupNames: [...new Set(s.groups.map(g => g.name))],
        }))
    }

    removeHistory (index: number): void {
        const list = this.readHistory()
        list.splice(index, 1)
        this.writeHistory(list)
    }

    /** 기록에 있는 세션을 지금 탭 뒤에 연다 */
    async restoreFromHistory (index: number): Promise<void> {
        const session = this.readHistory()[index]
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

    async openSession (session: LastSession): Promise<void> {
        const idMap = new Map<string, string>()
        // 같은 그룹은 동시에 하나만: 이미 열려 있는 그룹(저장된 그룹은 id, 저장 안 된 그룹은 이름으로 비교)은 그 탭까지 건너뛴다
        const skipped = new Set<string>()
        const skippedNames: string[] = []
        for (const g of session.groups) {
            const saved = g.savedGroupId ? this.store.find(g.savedGroupId) : undefined
            const name = saved?.name ?? g.name
            const openAlready = saved
                ? this.opener.findOpen(saved.id)
                : [...this.runtime.groups.values()].find(o => !o.savedGroupId && o.name === name && this.runtime.groupMembers(o.instanceId).length > 0)
            if (openAlready) {
                skipped.add(g.instanceId)
                skippedNames.push(name)
                continue
            }
            const group = this.runtime.createGroup(null, saved?.name ?? g.name, saved?.color ?? g.color)
            group.savedGroupId = saved ? saved.id : null
            group.collapsed = !!g.collapsed
            idMap.set(g.instanceId, group.instanceId)
        }
        const tabs = session.tabs.filter(t => !t.group || !skipped.has(t.group))
        if (skippedNames.length) {
            this.notifications.info(t('notify.skippedOpenGroups', { names: skippedNames.join(', ') }))
            this.logger.log('session-groups-skipped', skippedNames)
        }
        if (!tabs.length) {
            return
        }
        const opened = await this.opener.openItems(tabs.map(t => ({
            token: t.token,
            connect: 'on-activate' as ConnectMode,
            group: t.group ? idMap.get(t.group) ?? null : null,
        })))
        const active = session.tabs[session.activeIndex]
        this.opener.activateAfterOpen(opened, Math.max(tabs.indexOf(active), 0))
        this.logger.log('last-session-restored', { tabs: opened.length, groups: session.groups.length - skippedNames.length })
    }
}
