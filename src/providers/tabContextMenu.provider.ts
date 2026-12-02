import { Injectable } from '@angular/core'
import { NgbModal } from '@ng-bootstrap/ng-bootstrap'
import { BaseTabComponent, MenuItemOptions, TabContextMenuItemProvider } from 'tabby-core'
import { GroupRuntimeService } from '../services/groupRuntime.service'
import { GroupStoreService } from '../services/groupStore.service'
import { prompt } from './prompt'

/** 탭 우클릭 메뉴: 그룹 저장·이름 변경·빼기·닫기, 그룹에 추가 */
@Injectable()
export class TabGroupsContextMenuProvider extends TabContextMenuItemProvider {
    weight = 5

    constructor (
        private runtime: GroupRuntimeService,
        private store: GroupStoreService,
        private ngbModal: NgbModal,
    ) {
        super()
    }

    async getItems (tab: BaseTabComponent, tabHeader?: boolean): Promise<MenuItemOptions[]> {
        if (!tabHeader) {
            return []
        }
        const group = this.runtime.groupOf(tab)
        const items: MenuItemOptions[] = []
        if (group) {
            items.push({
                label: `그룹 "${group.name}"`,
                submenu: [
                    {
                        label: group.savedGroupId ? '현재 상태를 저장된 그룹에 반영' : '이 그룹 저장',
                        click: async () => {
                            if (group.savedGroupId) {
                                await this.store.updateFromOpenGroup(group.instanceId, 'manual')
                            } else {
                                await this.store.saveTabsAsGroup(group.name, this.runtime.groupMembers(group.instanceId))
                            }
                        },
                    },
                    {
                        label: '그룹 이름 변경…',
                        click: async () => {
                            const name = await prompt(this.ngbModal, '그룹 이름', group.name)
                            if (name) {
                                this.runtime.rename(group.instanceId, name)
                            }
                        },
                    },
                    { label: '이 탭을 그룹에서 빼기', click: () => this.runtime.removeFromGroup(tab) },
                    { label: '그룹 전체 닫기', click: () => this.runtime.closeGroup(group.instanceId) },
                ],
            })
        } else {
            const groups = [...this.runtime.groups.values()]
            items.push({
                label: '그룹에 추가',
                submenu: [
                    ...groups.map(g => ({ label: g.name, click: () => this.runtime.addToGroup(tab, g.instanceId) })),
                    ...groups.length ? [{ type: 'separator' } as MenuItemOptions] : [],
                    {
                        label: '이 탭으로 새 그룹 만들기…',
                        click: async () => {
                            const name = await prompt(this.ngbModal, '새 그룹 이름')
                            if (name) {
                                await this.store.saveTabsAsGroup(name, [tab])
                            }
                        },
                    },
                ],
            })
        }
        return items
    }
}
