import { Injectable } from '@angular/core'
import { AppService, BaseTabComponent, MenuItemOptions, TabContextMenuItemProvider } from 'tabby-core'
import { ConnectionWatchService } from '../services/connectionWatch.service'
import { GroupActionsService } from '../services/groupActions.service'
import { GroupOpenerService } from '../services/groupOpener.service'
import { GroupRuntimeService } from '../services/groupRuntime.service'
import { GroupStoreService } from '../services/groupStore.service'
import { GROUP_COLOR_NAMES, GROUP_COLORS } from '../util'

export const PLUGIN_DISPLAY_NAME = 'TabKit'

/**
 * 탭 우클릭 메뉴. TabKit 항목을 루트 메뉴 하나에 모은다.
 *
 * 주의: Tabby는 탭 머리 우클릭 시 플러그인 메뉴를 두 번 부른다 (탭 자체, 그리고 그 탭 안의 포커스된 pane).
 * pane은 탭바에 있는 탭이 아니므로 그룹 대상이 될 수 없다. pane에 "그룹에 추가"를 보여 주면
 * pane이 탭바에 따로 끼워져 "더미 탭"이 생긴다 (0.2.0 버그). 탭바에 있는 탭에만 메뉴를 만든다.
 */
@Injectable({ providedIn: 'root' })
export class TabKitContextMenuProvider extends TabContextMenuItemProvider {
    weight = 5

    constructor (
        private app: AppService,
        private runtime: GroupRuntimeService,
        private store: GroupStoreService,
        private actions: GroupActionsService,
        private opener: GroupOpenerService,
        private connections: ConnectionWatchService,
    ) {
        super()
    }

    async getItems (tab: BaseTabComponent, tabHeader?: boolean): Promise<MenuItemOptions[]> {
        if (!tabHeader || !this.app.tabs.includes(tab)) {
            return []
        }
        const group = this.runtime.groupOf(tab)
        const openGroups = [...this.runtime.groups.values()]
        // 1) 그룹 만들기·넣기·없애기는 한곳에 모은다
        const items: MenuItemOptions[] = [
            {
                label: '새 그룹 만들기…',
                enabled: !group,
                click: () => this.actions.saveTabsWithPrompt([tab]),
            },
            {
                label: '그룹에 추가',
                // 이미 그룹에 들어 있는 탭은 추가할 수 없다 (먼저 그룹에서 빼야 한다)
                enabled: !group && openGroups.length > 0,
                submenu: openGroups.map(g => ({
                    label: g.name,
                    click: () => this.runtime.addToGroup(tab, g.instanceId),
                })),
            },
            {
                label: '그룹 제거 (탭은 그대로 둠)',
                enabled: !!group,
                click: () => group && this.runtime.ungroup(group.instanceId),
            },
            { type: 'separator' },
            // 저장된 그룹 열기 (즐겨찾기 → 최근 사용 → 목록 순)
            {
                label: '저장된 그룹 열기',
                enabled: this.store.saved.length > 0,
                submenu: this.actions.sortedSaved().map(s => {
                    const open = !!this.opener.findOpen(s.id)
                    return {
                        label: `${s.favorite ? '★ ' : ''}${s.name}  (${s.tabs.length}개 탭${open ? ', 열려 있음' : ''})`,
                        click: () => this.actions.open(s.id),
                    }
                }),
            },
        ]
        if (group) {
            const linked = !!(group.savedGroupId && this.store.find(group.savedGroupId))
            // 2) 그룹 다루기
            items.push(
                { type: 'separator' },
                { label: `그룹 "${group.name}"`, enabled: false },
                {
                    label: '그룹 상태 저장',
                    click: async () => {
                        if (linked) {
                            await this.store.updateFromOpenGroup(group.instanceId, 'manual')
                        } else {
                            await this.actions.saveTabsWithPrompt(this.runtime.groupMembers(group.instanceId), group.name)
                        }
                    },
                },
                {
                    label: group.collapsed ? '그룹 펼치기' : '그룹 접기',
                    click: () => this.runtime.toggleCollapsed(group.instanceId),
                },
                {
                    label: '그룹 이름 변경…',
                    click: async () => {
                        const name = await this.actions.prompt('그룹 이름', group.name)
                        if (name) {
                            this.runtime.rename(group.instanceId, name)
                        }
                    },
                },
                {
                    label: '그룹 색',
                    submenu: GROUP_COLORS.map((color, i) => ({
                        label: GROUP_COLOR_NAMES[i],
                        type: 'radio' as const,
                        checked: group.color === color,
                        click: () => this.runtime.recolor(group.instanceId, color),
                    })),
                },
                { label: '이 탭을 그룹에서 빼기', click: () => this.runtime.removeFromGroup(tab) },
            )
            const dead = this.connections.disconnectedIn(group.instanceId).length
            if (dead) {
                items.push(
                    { type: 'separator' },
                    { label: `끊긴 연결 ${dead}개 다시 연결`, click: () => this.connections.reconnectGroup(group.instanceId) },
                    { label: `끊긴 연결 ${dead}개 닫기`, click: () => this.connections.closeDisconnected(group.instanceId) },
                )
            }
            items.push(
                // 3) 탭을 닫는 동작은 영향이 커서 맨 아래에 따로 두고 확인을 받는다
                { type: 'separator' },
                {
                    label: `그룹의 탭 ${this.runtime.groupMembers(group.instanceId).length}개 모두 닫기…`,
                    click: () => this.actions.confirmCloseGroup(group.instanceId),
                },
            )
        }
        return [{ label: PLUGIN_DISPLAY_NAME, submenu: items }]
    }
}
