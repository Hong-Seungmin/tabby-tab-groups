import { Injectable } from '@angular/core'
import { NgbModal } from '@ng-bootstrap/ng-bootstrap'
import {
    AppService, BaseTabComponent, ConfigProvider, ConfigService, MenuItemOptions, PromptModalComponent,
    SelectorService, TabContextMenuItemProvider, ToolbarButton, ToolbarButtonProvider,
} from 'tabby-core'
import { TabGroupsService } from './tabGroups.service'

const ICON = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4"><rect x="1.5" y="3.5" width="9" height="7" rx="1"/><path d="M4.5 3.5v-1a1 1 0 0 1 1-1h8a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-3"/><path d="M3 14.5h7"/></svg>`

export class TabGroupsConfigProvider extends ConfigProvider {
    defaults = {
        tabGroups: {
            saved: [],
            saveGroupsOnExit: true,
            restoreLastSession: true,
            connectOnActivate: true,
            dragGroupByHead: true,
            keepScrollback: false,
        },
    }
    platformDefaults = {}
}

async function prompt (ngbModal: NgbModal, text: string, value = ''): Promise<string | null> {
    const modal = ngbModal.open(PromptModalComponent)
    modal.componentInstance.prompt = text
    modal.componentInstance.value = value
    const result = await modal.result.catch(() => null)
    return result?.value?.trim() || null
}

@Injectable()
export class TabGroupsToolbarProvider extends ToolbarButtonProvider {
    constructor (
        private tabGroups: TabGroupsService,
        private selector: SelectorService,
        private app: AppService,
        private config: ConfigService,
        private ngbModal: NgbModal,
    ) {
        super()
        tabGroups.init()
    }

    provide (): ToolbarButton[] {
        return [{
            icon: ICON,
            title: 'Tab Groups',
            weight: 5,
            click: () => this.showMenu(),
        }]
    }

    async showMenu (): Promise<void> {
        const cfg = this.tabGroups.cfg
        const options: any[] = cfg.saved.map(s => ({
            name: s.name,
            description: `${s.tabs.length}개 탭`,
            group: '그룹 열기',
            color: s.color,
            weight: -10,
            callback: () => this.tabGroups.openGroup(s.id, 'append'),
        }))
        options.push({
            name: '현재 모든 탭을 새 그룹으로 저장…',
            group: '저장',
            weight: 10,
            callback: async () => {
                const name = await prompt(this.ngbModal, '새 그룹 이름')
                if (name) {
                    await this.tabGroups.saveTabsAsGroup(name, [...this.app.tabs])
                }
            },
        })
        options.push({
            name: `종료 시 그룹 저장: ${cfg.saveGroupsOnExit ? '켜짐' : '꺼짐'}`,
            description: '전환',
            group: '설정',
            weight: 10,
            callback: () => {
                cfg.saveGroupsOnExit = !cfg.saveGroupsOnExit
                this.config.save()
            },
        })
        options.push({
            name: `시작 시 마지막 세션 복원: ${cfg.restoreLastSession ? '켜짐' : '꺼짐'}`,
            description: '전환',
            group: '설정',
            weight: 10,
            callback: () => {
                cfg.restoreLastSession = !cfg.restoreLastSession
                this.config.save()
            },
        })
        options.push({
            name: `활성화할 때 연결: ${cfg.connectOnActivate ? '켜짐' : '꺼짐'}`,
            description: '전환',
            group: '설정',
            weight: 10,
            callback: () => {
                cfg.connectOnActivate = !cfg.connectOnActivate
                this.config.save()
            },
        })
        for (const s of cfg.saved) {
            options.push({
                name: `저장된 그룹 삭제: ${s.name}`,
                group: '관리',
                weight: 20,
                callback: async () => {
                    // PoC 발견: 빠른 선택 창에서 이름으로 검색하면 삭제 항목이 먼저 잡힐 수 있어 확인을 받는다
                    if (!window.confirm(`저장된 그룹 "${s.name}"을(를) 삭제할까요?`)) {
                        return
                    }
                    cfg.saved = cfg.saved.filter(x => x.id !== s.id)
                    await this.config.save()
                },
            })
        }
        await this.selector.show('Tab Groups', options).catch(() => null)
    }
}

@Injectable()
export class TabGroupsContextMenuProvider extends TabContextMenuItemProvider {
    weight = 5

    constructor (
        private tabGroups: TabGroupsService,
        private ngbModal: NgbModal,
        private app: AppService,
    ) {
        super()
    }

    async getItems (tab: BaseTabComponent, tabHeader?: boolean): Promise<MenuItemOptions[]> {
        if (!tabHeader) {
            return []
        }
        const group = this.tabGroups.groupOf(tab)
        const items: MenuItemOptions[] = []
        if (group) {
            items.push({
                label: `그룹 "${group.name}"`,
                submenu: [
                    {
                        label: group.savedGroupId ? '현재 상태를 저장된 그룹에 반영' : '이 그룹 저장',
                        click: async () => {
                            if (group.savedGroupId) {
                                await this.tabGroups.updateSavedGroup(group.instanceId, 'manual')
                            } else {
                                await this.tabGroups.saveTabsAsGroup(group.name, this.tabGroups.groupMembers(group.instanceId))
                            }
                        },
                    },
                    {
                        label: '그룹 이름 변경…',
                        click: async () => {
                            const name = await prompt(this.ngbModal, '그룹 이름', group.name)
                            if (name) {
                                group.name = name
                                this.tabGroups.queueDecorate()
                            }
                        },
                    },
                    { label: '이 탭을 그룹에서 빼기', click: () => this.tabGroups.removeFromGroup(tab) },
                    { label: '그룹 전체 닫기', click: () => this.tabGroups.closeGroup(group.instanceId) },
                ],
            })
        } else {
            const groups = [...this.tabGroups.groups.values()]
            items.push({
                label: '그룹에 추가',
                submenu: [
                    ...groups.map(g => ({ label: g.name, click: () => this.tabGroups.addToGroup(tab, g.instanceId) })),
                    ...groups.length ? [{ type: 'separator' } as MenuItemOptions] : [],
                    {
                        label: '이 탭으로 새 그룹 만들기…',
                        click: async () => {
                            const name = await prompt(this.ngbModal, '새 그룹 이름')
                            if (name) {
                                await this.tabGroups.saveTabsAsGroup(name, [tab])
                            }
                        },
                    },
                ],
            })
        }
        return items
    }
}
