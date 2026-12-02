import { Injectable } from '@angular/core'
import { BaseTabComponent, MenuItemOptions, TabContextMenuItemProvider } from 'tabby-core'
import { GroupActionsService } from '../services/groupActions.service'
import { GroupRuntimeService } from '../services/groupRuntime.service'
import { GroupStoreService } from '../services/groupStore.service'
import { GROUP_COLOR_NAMES, GROUP_COLORS } from '../util'

/** 탭 우클릭 메뉴: 그룹 저장·이름·색 변경·빼기·닫기, 그룹에 추가 */
@Injectable()
export class TabGroupsContextMenuProvider extends TabContextMenuItemProvider {
    weight = 5

    constructor (
        private runtime: GroupRuntimeService,
        private store: GroupStoreService,
        private actions: GroupActionsService,
    ) {
        super()
    }

    async getItems (tab: BaseTabComponent, tabHeader?: boolean): Promise<MenuItemOptions[]> {
        if (!tabHeader) {
            return []
        }
        const group = this.runtime.groupOf(tab)
        if (group) {
            const linked = !!(group.savedGroupId && this.store.find(group.savedGroupId))
            return [{
                label: `그룹 "${group.name}"`,
                submenu: [
                    {
                        label: linked ? '현재 상태를 저장된 그룹에 반영' : '이 그룹 저장…',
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
                    { type: 'separator' },
                    { label: '이 탭을 그룹에서 빼기', click: () => this.runtime.removeFromGroup(tab) },
                    { label: '그룹 해제 (탭은 유지)', click: () => this.runtime.ungroup(group.instanceId) },
                    { label: '그룹 전체 닫기', click: () => this.runtime.closeGroup(group.instanceId) },
                ],
            }]
        }
        const groups = [...this.runtime.groups.values()]
        return [{
            label: '그룹에 추가',
            submenu: [
                ...groups.map(g => ({ label: g.name, click: () => this.runtime.addToGroup(tab, g.instanceId) })),
                ...groups.length ? [{ type: 'separator' } as MenuItemOptions] : [],
                {
                    label: '이 탭으로 새 그룹 만들기…',
                    click: async () => {
                        await this.actions.saveTabsWithPrompt([tab])
                    },
                },
            ],
        }]
    }
}
