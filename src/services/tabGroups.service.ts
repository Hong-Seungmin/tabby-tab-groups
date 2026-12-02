import { Injectable, NgZone } from '@angular/core'
import { AppService, ConfigService, HotkeysService } from 'tabby-core'
import { TabGroupsCommandProvider } from '../providers/commands.provider'
import { HOTKEY_MENU, HOTKEY_SAVE_ALL, HOTKEY_SAVE_GROUP, HOTKEY_TOGGLE_COLLAPSE, SLOT_COUNT, hotkeySlot } from '../providers/hotkeys.provider'
import { GroupActionsService } from './groupActions.service'
import { GroupTransferService } from './groupTransfer.service'
import { ContributorsService } from './contributors.service'
import { ExitGuardService } from './exitGuard.service'
import { GroupDragHandler } from './groupDragHandler.service'
import { GroupOpenerService } from './groupOpener.service'
import { GroupRuntimeService } from './groupRuntime.service'
import { GroupStoreService } from './groupStore.service'
import { TabGroupsLogService } from './log.service'
import { SessionRestoreService } from './sessionRestore.service'
import { TabBarDecorator } from './tabBarDecorator.service'
import { TabOrderService } from './tabOrder.service'
import { TabSnapshotService } from './tabSnapshot.service'

/** 플러그인 시작점. 각 서비스를 켜고, 테스트 도구용 핸들을 window.__tabGroups에 둔다 */
@Injectable({ providedIn: 'root' })
export class TabGroupsService {
    private initialized = false

    constructor (
        public app: AppService,
        public config: ConfigService,
        public zone: NgZone,
        public logger: TabGroupsLogService,
        public tabOrder: TabOrderService,
        public runtime: GroupRuntimeService,
        public snapshot: TabSnapshotService,
        public store: GroupStoreService,
        public opener: GroupOpenerService,
        public sessionRestore: SessionRestoreService,
        public exitGuard: ExitGuardService,
        public decorator: TabBarDecorator,
        public drag: GroupDragHandler,
        public actions: GroupActionsService,
        public commands: TabGroupsCommandProvider,
        public transfer: GroupTransferService,
        public contrib: ContributorsService,
        private hotkeys: HotkeysService,
    ) { }

    init (): void {
        if (this.initialized) {
            return
        }
        this.initialized = true
        this.decorator.install()
        this.drag.install()
        this.exitGuard.install()
        this.sessionRestore.init()
        this.hotkeys.hotkey$.subscribe(id => this.onHotkey(id))
        this.app.tabOpened$.subscribe(tab => {
            tab.focused$.subscribe(() => this.logger.log('tab-focused', tab.customTitle || tab.title))
        })
        ;(window as any).__tabGroups = this
    }

    private onHotkey (id: string): void {
        if (id === HOTKEY_MENU) {
            this.actions.showMenu()
        } else if (id === HOTKEY_SAVE_ALL) {
            this.actions.saveWithPrompt('all')
        } else if (id === HOTKEY_SAVE_GROUP) {
            this.actions.saveWithPrompt('current-group')
        } else if (id === HOTKEY_TOGGLE_COLLAPSE) {
            const g = this.app.activeTab ? this.runtime.groupOf(this.app.activeTab) : null
            if (g) {
                this.runtime.toggleCollapsed(g.instanceId)
            }
        } else {
            for (let n = 1; n <= SLOT_COUNT; n++) {
                if (id === hotkeySlot(n)) {
                    this.actions.openSlot(n)
                }
            }
        }
    }

    // 테스트 도구와 이전 PoC 스크립트가 쓰는 단축 경로
    get cfg (): any { return this.config.store.tabGroups }
    get debugLog (): any[] { return this.logger.entries }
    get groups (): any { return this.runtime.groups }
    groupOf (tab: any): any { return this.runtime.groupOf(tab) }
    groupMembers (id: string): any[] { return this.runtime.groupMembers(id) }
    saveTabsAsGroup (name: string, tabs: any[]): Promise<any> { return this.store.saveTabsAsGroup(name, tabs) }
    openGroup (id: string, mode?: 'append' | 'replace'): Promise<void> { return this.opener.openGroup(id, mode) }
    captureTab (tab: any, includeState: boolean): Promise<any> { return this.snapshot.captureTab(tab, includeState) }
    removeFromGroup (tab: any): void { this.runtime.removeFromGroup(tab) }
}
