import { Injectable, Injector, NgZone } from '@angular/core'
import { debounceTime } from 'rxjs/operators'
import {
    AppService, BaseTabComponent, ConfigService, TabRecoveryService, TabsService, NotificationsService, SplitTabComponent,
} from 'tabby-core'
import { StandbyTabComponent } from './standbyTab.component'
import { ConnectMode, LastSession, OpenGroup, SavedGroup, TabGroupsConfig, GroupTab } from './models'
import { GROUP_STYLE } from './style'

const LAST_SESSION_KEY = 'tabGroups.lastSession'
const LAST_SESSION_HISTORY_KEY = 'tabGroups.lastSessionHistory'
const HISTORY_SIZE = 5
const GROUP_COLORS = ['#e5484d', '#f76b15', '#ffc53d', '#46a758', '#12a594', '#0090ff', '#8e4ec6', '#d6409f']

/** 연결(인증)이 필요한 탭 종류. 이 토큰들만 지연 탭으로 연다 */
const CONNECTABLE_TYPES = ['app:ssh-tab', 'app:telnet-tab', 'app:serial-tab']

function uid (): string {
    return Math.random().toString(36).slice(2, 10) + Date.now().toString(36)
}

/** 토큰에서 비밀 필드를 제거 (비밀번호는 Tabby 저장소에만 맡긴다) */
function stripSecrets (obj: any): any {
    if (Array.isArray(obj)) {
        return obj.map(stripSecrets)
    }
    if (obj && typeof obj === 'object') {
        const out: any = {}
        for (const [k, v] of Object.entries(obj)) {
            if (/^(password|passphrase|privateKeyPassphrase)$/i.test(k)) {
                continue
            }
            out[k] = stripSecrets(v)
        }
        return out
    }
    return obj
}

function containsConnectable (token: any): boolean {
    if (!token) {
        return false
    }
    if (CONNECTABLE_TYPES.includes(token.type)) {
        return true
    }
    // 관리자 권한 로컬 셸은 시작할 때 Windows UAC 창이 뜨므로 지연 대상에 포함
    if (token.type === 'app:local-tab' && token.profile?.options?.runAsAdministrator) {
        return true
    }
    return (token.children ?? []).some(containsConnectable)
}

/** 같은 원소 집합에서 한 원소만 이동했을 때 그 원소를 찾는다 */
function findMovedItem<T> (before: T[], after: T[]): T | null {
    if (before.length !== after.length || before.length < 2) {
        return null
    }
    if (!before.every(x => after.includes(x))) {
        return null
    }
    if (before.every((x, i) => after[i] === x)) {
        return null
    }
    for (const candidate of before) {
        const b = before.filter(x => x !== candidate)
        const a = after.filter(x => x !== candidate)
        if (b.every((x, i) => a[i] === x)) {
            return candidate
        }
    }
    return null
}

@Injectable({ providedIn: 'root' })
export class TabGroupsService {
    /** 실행 중인 그룹 */
    groups = new Map<string, OpenGroup>()
    /** 탭 → 그룹 instanceId */
    private membership = new WeakMap<BaseTabComponent, string>()
    private prevOrder: BaseTabComponent[] = []
    private reordering = false
    private initialized = false
    private styleEl: HTMLStyleElement | null = null
    private decorateQueued = false

    /** PoC 계측 로그 */
    pocLog: { t: number, event: string, detail?: any }[] = []

    constructor (
        private injector: Injector,
        private app: AppService,
        private config: ConfigService,
        private tabRecovery: TabRecoveryService,
        private tabsService: TabsService,
        private notifications: NotificationsService,
        /** PoC: CDP에서 호출할 때 Angular zone 안에서 실행하기 위해 공개 */
        public zone: NgZone,
    ) { }

    get cfg (): TabGroupsConfig {
        return this.config.store.tabGroups
    }

    log (event: string, detail?: any): void {
        this.pocLog.push({ t: Date.now(), event, detail })
        console.log('[tab-groups]', event, detail ?? '')
    }

    // ------------------------------------------------------------------ init

    init (): void {
        if (this.initialized) {
            return
        }
        this.initialized = true
        ;(window as any).__tabGroups = this

        this.injectStyle()
        this.patchCloseWindow()

        this.app.tabOpened$.subscribe(tab => {
            tab.focused$.subscribe(() => this.log('tab-focused', this.describe(tab)))
        })

        this.app.tabsChanged$.subscribe(() => this.onTabsChanged())
        this.app.tabsChanged$.pipe(debounceTime(1500)).subscribe(() => {
            this.saveLastSession('debounced').catch(e => this.log('save-error', String(e)))
        })

        this.config.ready$.toPromise().then(() => {
            setTimeout(() => this.onStartup(), 300)
        })

        const tabsEl = () => document.querySelector('app-root .tabs')
        const observer = new MutationObserver(() => this.queueDecorate())
        const attach = () => {
            const el = tabsEl()
            if (el) {
                observer.observe(el, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] })
                this.queueDecorate()
            } else {
                setTimeout(attach, 500)
            }
        }
        attach()
    }

    private async onStartup (): Promise<void> {
        this.log('startup', { recoverTabs: this.config.store.recoverTabs, restoreLastSession: this.cfg.restoreLastSession })
        if (this.config.store.recoverTabs && this.cfg.restoreLastSession) {
            this.notifications.notice('Tab Groups: 내장 "탭 복원"이 켜져 있어 마지막 세션 복원을 건너뜁니다. 내장 기능을 끄면 이 플러그인이 복원합니다.')
            return
        }
        if (this.cfg.restoreLastSession) {
            await this.restoreLastSession()
        }
    }

    // ----------------------------------------------------- snapshot (capture)

    async captureTab (tab: BaseTabComponent, includeState: boolean): Promise<any | null> {
        const token = await this.tabRecovery.getFullRecoveryToken(tab, { includeState })
        // PoC 발견: 분할 탭은 화면에 붙은 뒤(ngAfterViewInit)에야 자식 pane을 복원한다.
        // 그 전에 저장하면 빈 분할 탭이 저장되므로, 아직 복원 전이면 원래 토큰을 쓴다.
        const pending = (tab as any)._recoveredState
        if (token && tab instanceof SplitTabComponent && pending && !(token.children?.length)) {
            this.log('split-not-initialized-fallback', tab.customTitle || tab.title)
            return stripSecrets({ ...pending, ...token, children: pending.children, ratios: pending.ratios, orientation: pending.orientation })
        }
        return token ? stripSecrets(token) : null
    }

    /** 현재 탭 → 저장된 그룹의 탭 목록 */
    async captureTabs (tabs: BaseTabComponent[]): Promise<GroupTab[]> {
        const result: GroupTab[] = []
        for (const tab of tabs) {
            const token = await this.captureTab(tab, false)
            if (token) {
                result.push({ token, connect: this.cfg.connectOnActivate ? 'on-activate' : 'immediate' })
            }
        }
        return result
    }

    async saveTabsAsGroup (name: string, tabs: BaseTabComponent[]): Promise<SavedGroup> {
        const saved: SavedGroup = {
            id: uid(),
            name,
            color: GROUP_COLORS[this.cfg.saved.length % GROUP_COLORS.length],
            tabs: await this.captureTabs(tabs),
            activeIndex: Math.max(0, tabs.indexOf(this.app.activeTab!)),
            updatedAt: new Date().toISOString(),
        }
        this.cfg.saved = [...this.cfg.saved, saved]
        await this.config.save()
        // 저장한 탭들을 열린 그룹으로 묶는다
        const group = this.createGroup(saved)
        for (const t of tabs) {
            this.membership.set(t, group.instanceId)
        }
        this.normalizeGroups()
        this.queueDecorate()
        this.log('group-saved', { name, tabs: saved.tabs.length })
        return saved
    }

    /** 열린 그룹의 현재 상태를 저장된 그룹에 덮어쓴다 */
    async updateSavedGroup (instanceId: string, reason: string): Promise<boolean> {
        const group = this.groups.get(instanceId)
        if (!group?.savedGroupId) {
            return false
        }
        const members = this.groupMembers(instanceId)
        if (!members.length) {
            return false
        }
        const list = this.cfg.saved.map(s => ({ ...s }))
        const saved = list.find(s => s.id === group.savedGroupId)
        if (!saved) {
            return false
        }
        const prevConnect = new Map<string, ConnectMode>()
        saved.tabs.forEach(t => prevConnect.set(this.tokenKey(t.token), t.connect))
        saved.tabs = (await this.captureTabs(members)).map(t => ({
            ...t,
            connect: prevConnect.get(this.tokenKey(t.token)) ?? t.connect,
        }))
        saved.name = group.name
        saved.color = group.color
        const active = members.indexOf(this.app.activeTab!)
        saved.activeIndex = active >= 0 ? active : saved.activeIndex
        saved.updatedAt = new Date().toISOString()
        this.cfg.saved = list
        await this.config.save()
        this.log('saved-group-updated', { reason, name: saved.name, tabs: saved.tabs.length })
        return true
    }

    private tokenKey (token: any): string {
        return `${token?.type}|${token?.profile?.id ?? ''}|${token?.tabCustomTitle ?? token?.tabTitle ?? ''}`
    }

    // ------------------------------------------------------- open (restore)

    async openGroup (savedGroupId: string, mode: 'append' | 'replace' = 'append'): Promise<void> {
        const saved = this.cfg.saved.find(s => s.id === savedGroupId)
        if (!saved) {
            return
        }
        if (mode === 'replace' && !await this.app.closeAllTabs()) {
            return
        }
        const group = this.createGroup(saved)
        const opened = await this.openTokens(saved.tabs.map(t => ({ token: t.token, connect: t.connect, group: group.instanceId })))
        this.activateAfterOpen(opened, saved.activeIndex)
        this.log('group-opened', { name: saved.name, tabs: opened.length })
    }

    private createGroup (saved: Pick<SavedGroup, 'id' | 'name' | 'color'> | null, name?: string, color?: string): OpenGroup {
        const group: OpenGroup = {
            instanceId: uid(),
            savedGroupId: saved?.id ?? null,
            name: saved?.name ?? name ?? 'Group',
            color: saved?.color ?? color ?? GROUP_COLORS[this.groups.size % GROUP_COLORS.length],
        }
        this.groups.set(group.instanceId, group)
        return group
    }

    /**
     * 토큰 목록을 순서대로 탭으로 연다.
     * addTabRaw()가 탭마다 selectTab()을 호출하므로, 지연 탭은 열기가 끝날 때까지 "무장 해제" 상태로 둔다.
     */
    private async openTokens (items: { token: any, connect: ConnectMode, group: string | null }[]): Promise<BaseTabComponent[]> {
        const opened: BaseTabComponent[] = []
        this.reordering = true
        try {
            for (const item of items) {
                let tab: BaseTabComponent | null = null
                if (item.connect === 'on-activate' && this.cfg.connectOnActivate && containsConnectable(item.token)) {
                    tab = this.tabsService.create({
                        type: StandbyTabComponent,
                        inputs: {
                            innerToken: item.token,
                            title: item.token.tabTitle || '',
                            customTitle: item.token.tabCustomTitle || '',
                            color: item.token.tabColor ?? null,
                            icon: item.token.tabIcon ?? null,
                            pinned: item.token.tabPinned ?? false,
                        },
                    })
                    this.log('standby-created', this.describe(tab))
                } else {
                    const params = await this.tabRecovery.recoverTab(item.token)
                    if (params) {
                        tab = this.tabsService.create(params)
                        this.log('tab-created', this.describe(tab))
                    } else {
                        this.log('recover-failed', item.token?.type)
                        this.notifications.error(`Tab Groups: 복원할 수 없는 탭 (${item.token?.type})`)
                    }
                }
                if (tab) {
                    tab = this.wrapIfNeeded(tab)
                    if (item.group) {
                        this.membership.set(tab, item.group)
                    }
                    this.app.addTabRaw(tab)
                    opened.push(tab)
                }
            }
        } finally {
            this.reordering = false
        }
        this.prevOrder = [...this.app.tabs]
        this.queueDecorate()
        return opened
    }

    private activateAfterOpen (opened: BaseTabComponent[], activeIndex: number): void {
        for (const t of opened) {
            if (t instanceof StandbyTabComponent) {
                t.armed = true
            }
        }
        const target = opened[Math.min(Math.max(activeIndex, 0), opened.length - 1)]
        if (target) {
            this.app.selectTab(target)
            if (target instanceof StandbyTabComponent) {
                target.materialize('active-after-open')
            }
        }
    }

    /** 최상위 탭은 Tabby 관례대로 SplitTabComponent로 감싼다 (openNewTab과 같은 동작) */
    wrapIfNeeded (tab: BaseTabComponent): BaseTabComponent {
        if (tab instanceof SplitTabComponent || tab instanceof StandbyTabComponent) {
            return tab
        }
        const split = this.tabsService.create({ type: SplitTabComponent }) as SplitTabComponent
        split.addTab(tab, null, 'r')
        return split
    }

    /** 지연 탭이 실제 탭으로 바뀔 때 그룹 소속을 넘긴다 */
    transferMembership (from: BaseTabComponent, to: BaseTabComponent): void {
        const g = this.membership.get(from)
        if (g) {
            this.membership.set(to, g)
        }
    }

    // --------------------------------------------------------- last session

    async saveLastSession (reason: string): Promise<void> {
        if (this.app.tabs.length === 0 && reason === 'debounced') {
            return // 모든 탭을 닫은 상태는 덮어쓰지 않는다 (종료 시 저장은 별도)
        }
        const tabs: LastSession['tabs'] = []
        for (const tab of this.app.tabs) {
            const token = await this.captureTab(tab, this.cfg.keepScrollback)
            if (token) {
                tabs.push({ token, group: this.membership.get(tab) ?? null })
            }
        }
        const usedGroups = new Set(tabs.map(t => t.group).filter(Boolean))
        const session: LastSession = {
            savedAt: new Date().toISOString(),
            reason,
            tabs,
            groups: [...this.groups.values()].filter(g => usedGroups.has(g.instanceId)),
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
            this.log('last-session-store-failed', String(e))
        }
        this.log('last-session-saved', { reason, tabs: tabs.length, bytes: json.length })
    }

    async restoreLastSession (): Promise<void> {
        const raw = window.localStorage[LAST_SESSION_KEY]
        if (!raw) {
            return
        }
        const session: LastSession = JSON.parse(raw)
        const idMap = new Map<string, string>()
        for (const g of session.groups) {
            const saved = g.savedGroupId ? this.cfg.saved.find(s => s.id === g.savedGroupId) : null
            const group = this.createGroup(null, saved?.name ?? g.name, saved?.color ?? g.color)
            group.savedGroupId = saved ? saved.id : null
            idMap.set(g.instanceId, group.instanceId)
        }
        const opened = await this.openTokens(session.tabs.map(t => ({
            token: t.token,
            // 마지막 세션 복원도 연결이 필요한 탭은 활성화될 때 연결
            connect: 'on-activate' as ConnectMode,
            group: t.group ? idMap.get(t.group) ?? null : null,
        })))
        this.activateAfterOpen(opened, session.activeIndex)
        this.log('last-session-restored', { tabs: opened.length, groups: session.groups.length })
    }

    // ------------------------------------------------------------- exit hook

    private patchCloseWindow (): void {
        const app: any = this.app
        const original = app.closeWindow.bind(app)
        app.closeWindow = async () => {
            try {
                await this.onBeforeExit()
            } catch (e) {
                console.error('[tab-groups] exit save failed', e)
            }
            return original()
        }
    }

    async onBeforeExit (): Promise<void> {
        this.log('before-exit', { saveGroupsOnExit: this.cfg.saveGroupsOnExit })
        await this.saveLastSession('exit')
        if (this.cfg.saveGroupsOnExit) {
            for (const id of this.groups.keys()) {
                await this.updateSavedGroup(id, 'exit')
            }
        }
    }

    // ------------------------------------------------------ group membership

    groupOf (tab: BaseTabComponent): OpenGroup | null {
        const id = this.membership.get(tab)
        return id ? this.groups.get(id) ?? null : null
    }

    groupMembers (instanceId: string): BaseTabComponent[] {
        return this.app.tabs.filter(t => this.membership.get(t) === instanceId)
    }

    removeFromGroup (tab: BaseTabComponent): void {
        this.membership.delete(tab)
        this.normalizeGroups()
        this.queueDecorate()
    }

    addToGroup (tab: BaseTabComponent, instanceId: string): void {
        this.membership.set(tab, instanceId)
        // 그룹 마지막 탭 뒤로 옮긴다
        const members = this.groupMembers(instanceId).filter(t => t !== tab)
        const order = this.app.tabs.filter(t => t !== tab)
        const last = members[members.length - 1]
        order.splice(last ? order.indexOf(last) + 1 : order.length, 0, tab)
        this.applyOrder(order)
    }

    async closeGroup (instanceId: string): Promise<void> {
        for (const tab of this.groupMembers(instanceId)) {
            await this.app.closeTab(tab, true)
        }
        this.groups.delete(instanceId)
    }

    /** 탭 순서가 바뀌면: 그룹 첫 탭이면 그룹 전체를 끌고 가고, 아니면 Chrome처럼 이웃에 따라 소속을 정한다 */
    private onTabsChanged (): void {
        if (this.reordering) {
            return
        }
        const before = this.prevOrder
        const after = [...this.app.tabs]
        const moved = findMovedItem(before, after)
        if (moved) {
            const gid = this.membership.get(moved)
            const wasHead = gid && before.find(t => this.membership.get(t) === gid) === moved
            const memberCount = gid ? before.filter(t => this.membership.get(t) === gid).length : 0
            if (gid && wasHead && memberCount > 1 && this.cfg.dragGroupByHead) {
                // 그룹 전체 이동: 다른 멤버를 머리 탭 바로 뒤로 붙인다
                const others = before.filter(t => t !== moved && this.membership.get(t) === gid)
                const order = after.filter(t => !others.includes(t))
                order.splice(order.indexOf(moved) + 1, 0, ...others)
                // 다른 그룹 한가운데에 떨어뜨렸다면 그 그룹 뒤로 밀어낸다
                this.log('group-dragged', { group: this.groups.get(gid)?.name })
                this.applyOrder(this.pushOutOfForeignGroup(order, gid))
                return
            }
            const i = after.indexOf(moved)
            const left = after[i - 1] ? this.membership.get(after[i - 1]) : undefined
            const right = after[i + 1] ? this.membership.get(after[i + 1]) : undefined
            if (left && left === right) {
                this.membership.set(moved, left)
                this.log('tab-joined-group', { group: this.groups.get(left)?.name })
            } else if (gid && left !== gid && right !== gid) {
                this.membership.delete(moved)
                this.log('tab-left-group', { group: this.groups.get(gid)?.name })
            }
        } else {
            // 새로 열린 탭이 그룹 한가운데에 들어갔다면 그 그룹에 합류
            for (const tab of after) {
                if (!before.includes(tab) && !this.membership.get(tab)) {
                    const i = after.indexOf(tab)
                    const left = after[i - 1] ? this.membership.get(after[i - 1]) : undefined
                    const right = after[i + 1] ? this.membership.get(after[i + 1]) : undefined
                    if (left && left === right) {
                        this.membership.set(tab, left)
                    }
                }
            }
        }
        this.prevOrder = after
        this.normalizeGroups()
        this.queueDecorate()
    }

    private pushOutOfForeignGroup (order: BaseTabComponent[], gid: string): BaseTabComponent[] {
        const members = order.filter(t => this.membership.get(t) === gid)
        const start = order.indexOf(members[0])
        const left = order[start - 1] ? this.membership.get(order[start - 1]) : undefined
        const right = order[start + members.length] ? this.membership.get(order[start + members.length]) : undefined
        if (!left || left !== right || left === gid) {
            return order
        }
        const rest = order.filter(t => !members.includes(t))
        const foreign = rest.filter(t => this.membership.get(t) === left)
        const insertAt = rest.indexOf(foreign[foreign.length - 1]) + 1
        rest.splice(insertAt, 0, ...members)
        return rest
    }

    private applyOrder (order: BaseTabComponent[]): void {
        this.reordering = true
        try {
            this.app.tabs.splice(0, this.app.tabs.length, ...order)
            this.app.emitTabsChanged()
        } finally {
            this.reordering = false
        }
        this.prevOrder = [...this.app.tabs]
        this.normalizeGroups()
        this.queueDecorate()
    }

    /** 빈 그룹 정리 */
    private normalizeGroups (): void {
        for (const id of [...this.groups.keys()]) {
            if (!this.app.tabs.some(t => this.membership.get(t) === id)) {
                // 탭이 0개가 된 열린 그룹은 제거한다 (저장된 그룹을 빈 상태로 덮어쓰지 않도록)
                this.groups.delete(id)
            }
        }
    }

    // ----------------------------------------------------- tab bar visuals

    private injectStyle (): void {
        this.styleEl = document.createElement('style')
        this.styleEl.id = 'tab-groups-style'
        this.styleEl.textContent = GROUP_STYLE
        document.head.appendChild(this.styleEl)
    }

    queueDecorate (): void {
        if (this.decorateQueued) {
            return
        }
        this.decorateQueued = true
        requestAnimationFrame(() => {
            this.decorateQueued = false
            this.decorate()
        })
    }

    /** tab-header DOM에 그룹 속성을 단다. 애니메이션으로 사라지는 중인 요소는 [tab] 순서와 어긋날 수 있어 개수로 검증한다 */
    private decorate (): void {
        const headers = Array.from(document.querySelectorAll<HTMLElement>('app-root .tabs > tab-header'))
            .filter(h => !h.classList.contains('ng-animating') && h.style.display !== 'none')
        const tabs = this.app.tabs
        if (headers.length !== tabs.length) {
            setTimeout(() => this.queueDecorate(), 150)
            return
        }
        headers.forEach((el, i) => {
            const gid = this.membership.get(tabs[i])
            const group = gid ? this.groups.get(gid) : null
            const prev = i > 0 ? this.membership.get(tabs[i - 1]) : undefined
            const next = i < tabs.length - 1 ? this.membership.get(tabs[i + 1]) : undefined
            el.classList.toggle('tg-in-group', !!group)
            el.classList.toggle('tg-group-start', !!group && prev !== gid)
            el.classList.toggle('tg-group-end', !!group && next !== gid)
            if (group) {
                el.style.setProperty('--tg-color', group.color)
                el.setAttribute('data-tg-label', group.name)
                el.setAttribute('title', `[${group.name}] ${tabs[i].customTitle || tabs[i].title}`)
            } else {
                el.style.removeProperty('--tg-color')
                el.removeAttribute('data-tg-label')
            }
        })
    }

    // ------------------------------------------------------------- helpers

    describe (tab: BaseTabComponent): any {
        return {
            title: tab.customTitle || tab.title,
            kind: tab instanceof StandbyTabComponent ? 'standby' : tab.constructor.name,
            group: this.groupOf(tab)?.name ?? null,
        }
    }
}
