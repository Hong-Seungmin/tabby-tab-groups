import { Injectable } from '@angular/core'
import { NgbModal } from '@ng-bootstrap/ng-bootstrap'
import { AppService, BaseTabComponent, PromptModalComponent, SelectorOption, SelectorService } from 'tabby-core'
import { SaveScope, SavedGroup } from '../models'
import { GroupOpenerService } from './groupOpener.service'
import { GroupRuntimeService } from './groupRuntime.service'
import { GroupStoreService } from './groupStore.service'
import { SessionRestoreService, formatTime } from './sessionRestore.service'
import { WorkspaceService } from './workspace.service'

/**
 * 사용자 동작 (F2 그룹으로 저장, F3 그룹 열기, F5 실행 진입점).
 * 툴바·단축키·명령 팔레트·탭 우클릭 메뉴가 모두 이 서비스를 부른다.
 */
@Injectable({ providedIn: 'root' })
export class GroupActionsService {
    constructor (
        private app: AppService,
        private selector: SelectorService,
        private ngbModal: NgbModal,
        private store: GroupStoreService,
        private runtime: GroupRuntimeService,
        private opener: GroupOpenerService,
        private sessionRestore: SessionRestoreService,
        private workspaces: WorkspaceService,
    ) { }

    /** 즐겨찾기 → 최근 사용 → 목록 순서 */
    sortedSaved (): SavedGroup[] {
        const order = new Map(this.store.saved.map((s, i) => [s.id, i]))
        return [...this.store.saved].sort((a, b) =>
            Number(!!b.favorite) - Number(!!a.favorite)
            || (b.lastUsedAt ?? '').localeCompare(a.lastUsedAt ?? '')
            || order.get(a.id)! - order.get(b.id)!,
        )
    }

    /** 툴바 버튼·단축키로 여는 빠른 선택 창: 그룹 열기 / 이전 세션 열기 (저장은 우클릭 메뉴·명령 팔레트에서) */
    async showMenu (): Promise<void> {
        const options: SelectorOption<void>[] = this.sortedSaved().map(s => {
            const slot = this.store.saved.indexOf(s) + 1
            const open = !!this.opener.findOpen(s.id)
            return {
                name: `${s.favorite ? '★ ' : ''}${s.name}`,
                description: [
                    `${s.tabs.length}개 탭`,
                    open ? '열려 있음' : null,
                    slot <= 9 ? `슬롯 ${slot}` : null,
                ].filter(Boolean).join(' · '),
                group: '그룹 열기',
                color: s.color,
                weight: -10,
                callback: () => this.open(s.id),
            }
        })
        // 작업 공간: 이름 붙여 저장한 탭·그룹 전체
        for (const w of this.workspaces.list) {
            options.push({
                name: w.name,
                description: `${this.workspaces.describe(w)} · ${formatTime(w.savedAt)} 저장`,
                group: '작업 공간 열기',
                weight: 5,
                callback: () => this.workspaces.open(w.id),
            })
        }
        if (this.app.tabs.length) {
            options.push({
                name: '지금 상태를 작업 공간으로 저장…',
                description: `열린 탭 ${this.app.tabs.length}개와 그룹을 이름 붙여 저장합니다`,
                group: '작업 공간 열기',
                weight: 6,
                callback: () => this.workspaces.saveWithPrompt(),
            })
        }
        // 이전 세션 열기: 종료 시점 기록 (최신순). 지금 탭 뒤에 추가로 연다
        this.sessionRestore.listHistory().forEach((h, k) => {
            options.push({
                name: `이전 세션 ${formatTime(h.savedAt)}`,
                description: `${h.tabCount}개 탭${h.groupNames.length ? ' · 그룹 ' + h.groupNames.join(', ') : ''}`,
                group: '이전 세션 열기',
                weight: 10 + k,
                callback: () => this.sessionRestore.restoreFromHistory(k),
            })
        })
        if (!options.length) {
            options.push({ name: '저장된 그룹이나 이전 세션이 없습니다', description: '탭 우클릭 → TabKit → 새 그룹 만들기', callback: () => null })
        }
        await this.selector.show('TabKit', options).catch(() => null)
    }

    async open (savedGroupId: string): Promise<void> {
        await this.opener.openGroup(savedGroupId)
    }

    /** 단축키 슬롯 n(1~9) = 저장된 그룹 목록의 n번째 */
    async openSlot (slot: number): Promise<void> {
        const saved = this.store.saved[slot - 1]
        if (saved) {
            await this.open(saved.id)
        }
    }

    tabsForScope (scope: SaveScope): BaseTabComponent[] {
        const active = this.app.activeTab
        if (scope === 'current-tab') {
            return active ? [active] : []
        }
        if (scope === 'current-group') {
            const g = active ? this.runtime.groupOf(active) : null
            return g ? this.runtime.groupMembers(g.instanceId) : []
        }
        return [...this.app.tabs]
    }

    /**
     * 범위의 탭을 저장한다.
     * 현재 그룹이 저장된 그룹과 연결돼 있으면 묻지 않고 그 그룹에 반영한다.
     */
    async saveWithPrompt (scope: SaveScope): Promise<SavedGroup | null> {
        const tabs = this.tabsForScope(scope)
        const current = this.app.activeTab ? this.runtime.groupOf(this.app.activeTab) : null
        if (scope === 'current-group' && current?.savedGroupId && this.store.find(current.savedGroupId)) {
            await this.store.updateFromOpenGroup(current.instanceId, 'manual')
            return this.store.find(current.savedGroupId) ?? null
        }
        return this.saveTabsWithPrompt(tabs, scope === 'current-group' && current ? current.name : '')
    }

    /** 이름을 묻고 저장한다. 같은 이름의 저장된 그룹이 있으면 덮어쓸지 묻는다 */
    async saveTabsWithPrompt (tabs: BaseTabComponent[], suggestedName = ''): Promise<SavedGroup | null> {
        if (!tabs.length) {
            return null
        }
        const name = await this.prompt('그룹 이름', suggestedName)
        if (!name) {
            return null
        }
        const same = this.store.findByName(name)
        if (same) {
            const choice = await this.choose(`"${name}" 그룹이 이미 있습니다`, [
                { name: '덮어쓰기', description: '기존 그룹의 탭 구성을 지금 탭으로 바꿉니다', result: 'overwrite' },
                { name: '새 그룹으로 저장', description: `"${this.uniqueName(name)}"(으)로 저장합니다`, result: 'new' },
                { name: '취소', result: 'cancel' },
            ])
            if (!choice || choice === 'cancel') {
                return null
            }
            if (choice === 'overwrite') {
                return this.store.saveTabsAsGroup(name, tabs, same.id)
            }
            return this.store.saveTabsAsGroup(this.uniqueName(name), tabs)
        }
        return this.store.saveTabsAsGroup(name, tabs)
    }

    /** 그룹의 탭을 모두 닫기 전에 확인한다 (실수로 누르면 영향이 크다) */
    async confirmCloseGroup (instanceId: string): Promise<void> {
        const group = this.runtime.groups.get(instanceId)
        if (!group) {
            return
        }
        const count = this.runtime.groupMembers(instanceId).length
        const choice = await this.choose(`그룹 "${group.name}"의 탭 ${count}개를 모두 닫을까요?`, [
            { name: '취소', result: 'cancel' },
            { name: `탭 ${count}개 닫기`, description: '실행 중인 연결과 작업이 모두 종료됩니다', result: 'close' },
        ])
        if (choice === 'close') {
            await this.runtime.closeGroup(instanceId)
        }
    }

    async confirmRemove (saved: SavedGroup): Promise<boolean> {
        const choice = await this.choose(`저장된 그룹 "${saved.name}"을(를) 삭제할까요?`, [
            { name: '취소', result: 'cancel' },
            { name: '삭제', description: '열려 있는 탭은 닫히지 않습니다', result: 'delete' },
        ])
        if (choice !== 'delete') {
            return false
        }
        await this.store.remove(saved.id)
        return true
    }

    /** Tabby 앱 안의 선택 창으로 묻는다 (OS 대화상자를 쓰지 않음) */
    async choose<T> (title: string, options: { name: string, description?: string, result: T }[]): Promise<T | null> {
        return this.selector.show<T>(title, options.map((o, i) => ({ ...o, weight: i }))).catch(() => null)
    }

    async prompt (text: string, value = ''): Promise<string | null> {
        const modal = this.ngbModal.open(PromptModalComponent)
        modal.componentInstance.prompt = text
        modal.componentInstance.value = value
        const result = await modal.result.catch(() => null)
        return result?.value?.trim() || null
    }

    private uniqueName (name: string): string {
        let i = 2
        while (this.store.findByName(`${name} (${i})`)) {
            i++
        }
        return `${name} (${i})`
    }
}
