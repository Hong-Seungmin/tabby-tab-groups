import { Injectable } from '@angular/core'
import {
    AppService, BaseTabComponent, ConfigService, NotificationsService, SplitTabComponent, TabRecoveryService, TabsService,
} from 'tabby-core'
import { StandbyTabComponent } from '../components/standbyTab.component'
import { UnrestorableTabComponent } from '../components/unrestorableTab.component'
import { ConnectMode, OpenGroup, OpenMode, TabKitConfig } from '../models'
import { needsStandby } from '../util'
import { ContributorsService } from './contributors.service'
import { GroupRuntimeService } from './groupRuntime.service'
import { GroupStoreService } from './groupStore.service'
import { TabKitLogService } from './log.service'
import { TabOrderService } from './tabOrder.service'

export interface OpenItem {
    token: any
    connect: ConnectMode
    group: string | null
}

/** 저장된 그룹·마지막 세션을 탭으로 연다 */
@Injectable({ providedIn: 'root' })
export class GroupOpenerService {
    constructor (
        private app: AppService,
        private config: ConfigService,
        private tabRecovery: TabRecoveryService,
        private tabsService: TabsService,
        private notifications: NotificationsService,
        private runtime: GroupRuntimeService,
        private store: GroupStoreService,
        private tabOrder: TabOrderService,
        private logger: TabKitLogService,
        private contributors: ContributorsService,
    ) { }

    private get cfg (): TabKitConfig {
        return this.config.store.tabkit
    }

    /** 이 저장된 그룹이 이미 열려 있으면 그 열린 그룹 */
    findOpen (savedGroupId: string): OpenGroup | undefined {
        return [...this.runtime.groups.values()].find(g => g.savedGroupId === savedGroupId && this.runtime.groupMembers(g.instanceId).length > 0)
    }

    /**
     * 저장된 그룹을 연다.
     * - mode를 주지 않으면 저장된 그룹의 열기 방식(기본 append)을 쓴다.
     * - 이미 열려 있으면 새로 열지 않고 그 그룹의 첫 탭으로 이동한다 (같은 SSH 탭이 중복으로 생기지 않도록).
     */
    async openGroup (savedGroupId: string, mode?: OpenMode, options?: { allowDuplicate?: boolean }): Promise<void> {
        const saved = this.store.find(savedGroupId)
        if (!saved) {
            return
        }
        const already = this.findOpen(savedGroupId)
        if (already && !options?.allowDuplicate) {
            this.app.selectTab(this.runtime.groupMembers(already.instanceId)[0])
            this.notifications.info(`TabKit: "${saved.name}" 그룹은 이미 열려 있습니다.`)
            return
        }
        mode = mode ?? saved.openMode ?? 'append'
        if (mode === 'replace' && !await this.app.closeAllTabs()) {
            return
        }
        await this.store.markUsed(saved.id)
        const group = this.runtime.createGroup(saved)
        const opened = await this.openItems(saved.tabs.map(t => ({ token: t.token, connect: t.connect, group: group.instanceId })))
        this.activateAfterOpen(opened, saved.activeIndex)
        this.logger.log('group-opened', { name: saved.name, tabs: opened.length })
    }

    /**
     * 토큰 목록을 순서대로 탭으로 연다.
     * addTabRaw()가 탭마다 selectTab()을 호출하므로 대기 탭은 열기가 끝날 때까지 비활성(armed=false)으로 둔다.
     */
    async openItems (items: OpenItem[]): Promise<BaseTabComponent[]> {
        const opened: BaseTabComponent[] = []
        await this.tabOrder.withoutTracking(async () => {
            for (const item of items) {
                let tab = await this.createTab(item)
                if (!tab) {
                    continue
                }
                tab = this.wrapIfNeeded(tab)
                this.runtime.assign(tab, item.group)
                this.app.addTabRaw(tab)
                if (!this.isPlaceholder(tab)) {
                    await this.contributors.apply(tab, item.token)
                }
                opened.push(tab)
            }
        })
        this.runtime.normalize()
        return opened
    }

    private async createTab (item: OpenItem): Promise<BaseTabComponent | null> {
        if (item.connect === 'on-activate' && this.cfg.connectOnActivate && needsStandby(item.token)) {
            const tab = this.tabsService.create({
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
            this.logger.log('standby-created', item.token.tabCustomTitle || item.token.tabTitle)
            return tab
        }
        const token = this.resolveProfiles(item.token)
        const params = await this.tabRecovery.recoverTab(token)
        if (!params) {
            return this.createUnrestorable(item.token)
        }
        return this.tabsService.create(params)
    }

    /** 복원 불가 탭 (F9): 토큰을 버리지 않고 자리표시로 연다 */
    private createUnrestorable (token: any): BaseTabComponent {
        this.logger.log('recover-failed', token?.type)
        return this.tabsService.create({
            type: UnrestorableTabComponent,
            inputs: {
                innerToken: token,
                customTitle: token.tabCustomTitle || '',
                color: token.tabColor ?? null,
                pinned: token.tabPinned ?? false,
            },
        })
    }

    /**
     * 저장된 프로필 참조 해석 (기획서 §5.2).
     * 토큰에는 저장 당시 프로필 복사본이 들어 있다. 같은 id의 프로필이 지금도 있으면 현재 값을 쓰고
     * (호스트·포트 등을 바꾼 경우 반영), 작업 폴더처럼 탭에서 바뀐 값만 저장본에서 가져온다.
     * 프로필이 지워졌으면 저장본을 그대로 쓴다. 저장된 화면 내용(savedState)은 버린다.
     */
    resolveProfiles (token: any): any {
        const profiles: any[] = this.config.store.profiles ?? []
        const walk = (node: any): any => {
            if (!node || typeof node !== 'object') {
                return node
            }
            const out = { ...node }
            // 이전 버전에서 저장된 화면 내용은 쓰지 않는다 ("History restored"로 지난 화면이 현재 접속처럼 보이지 않도록)
            delete out.savedState
            if (out.profile?.options?.restoreFromPTYID) {
                out.profile = { ...out.profile, options: { ...out.profile.options } }
                delete out.profile.options.restoreFromPTYID
            }
            if (out.profile?.id) {
                const current = profiles.find(p => p.id === out.profile.id)
                if (current) {
                    const fresh = JSON.parse(JSON.stringify(current))
                    out.profile = {
                        ...fresh,
                        options: {
                            ...fresh.options,
                            ...out.profile.options?.cwd ? { cwd: out.profile.options.cwd } : {},
                        },
                    }
                }
            }
            if (Array.isArray(out.children)) {
                out.children = out.children.map(walk)
            }
            return out
        }
        return walk(token)
    }

    activateAfterOpen (opened: BaseTabComponent[], activeIndex: number): void {
        for (const t of opened) {
            if (t instanceof StandbyTabComponent) {
                t.armed = true
            }
        }
        const target = opened[Math.min(Math.max(activeIndex, 0), opened.length - 1)]
        if (target) {
            this.app.selectTab(target)
            if (target instanceof StandbyTabComponent) {
                this.activateStandby(target, 'active-after-open')
            }
        }
    }

    /** 대기 탭을 같은 위치의 실제 탭으로 바꾼다. 실제 탭이 바로 포커스를 받아 연결·인증이 이 탭 위에서 일어난다 */
    async activateStandby (standby: StandbyTabComponent, reason: string): Promise<void> {
        if (standby.activating) {
            return
        }
        standby.activating = true
        this.logger.log('standby-activate', { title: standby.customTitle || standby.title, reason })
        // 대기 중에 사용자가 바꾼 이름·색을 반영하려고 전체 토큰을 다시 만든다
        const token = await this.tabRecovery.getFullRecoveryToken(standby, { includeState: false })
        const params = token ? await this.tabRecovery.recoverTab(this.resolveProfiles(token)) : null
        const tab = params ? this.wrapIfNeeded(this.tabsService.create(params)) : this.createUnrestorable(token ?? standby.innerToken)
        this.replaceInPlace(standby, tab)
        if (params) {
            await this.contributors.apply(tab, token)
        }
    }

    private isPlaceholder (tab: BaseTabComponent): boolean {
        return tab instanceof StandbyTabComponent || tab instanceof UnrestorableTabComponent
    }

    /** 복원 불가 탭에서 [다시 시도] */
    async retryUnrestorable (placeholder: UnrestorableTabComponent): Promise<void> {
        const params = await this.tabRecovery.recoverTab(this.resolveProfiles(placeholder.innerToken))
        if (!params) {
            this.notifications.error('TabKit: 여전히 복원할 수 없습니다.')
            return
        }
        const tab = this.wrapIfNeeded(this.tabsService.create(params))
        this.replaceInPlace(placeholder, tab)
        await this.contributors.apply(tab, placeholder.innerToken)
    }

    /** 자리표시 탭을 같은 위치·같은 그룹의 탭으로 바꾼다 */
    private replaceInPlace (placeholder: BaseTabComponent, tab: BaseTabComponent): void {
        this.runtime.transferMembership(placeholder, tab)
        this.app.addTabRaw(tab, this.app.tabs.indexOf(placeholder) + 1)
        placeholder.destroy()
    }

    /** 최상위 탭은 Tabby 관례대로 SplitTabComponent로 감싼다 (openNewTab과 같은 동작) */
    wrapIfNeeded (tab: BaseTabComponent): BaseTabComponent {
        if (tab instanceof SplitTabComponent || tab instanceof StandbyTabComponent || tab instanceof UnrestorableTabComponent) {
            return tab
        }
        const split = this.tabsService.create({ type: SplitTabComponent }) as SplitTabComponent
        split.addTab(tab, null, 'r')
        return split
    }
}
