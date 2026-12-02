import { Injectable } from '@angular/core'
import { NgbModal } from '@ng-bootstrap/ng-bootstrap'
import { AppService, ConfigService, SelectorService, ToolbarButton, ToolbarButtonProvider } from 'tabby-core'
import { GroupOpenerService } from '../services/groupOpener.service'
import { GroupStoreService } from '../services/groupStore.service'
import { prompt } from './prompt'

const ICON = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4"><rect x="1.5" y="3.5" width="9" height="7" rx="1"/><path d="M4.5 3.5v-1a1 1 0 0 1 1-1h8a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-3"/><path d="M3 14.5h7"/></svg>`

/** 툴바 버튼 → 빠른 선택 창 (F5). M1에서 드롭다운·즐겨찾기·최근 그룹으로 확장 */
@Injectable()
export class TabGroupsToolbarProvider extends ToolbarButtonProvider {
    constructor (
        private store: GroupStoreService,
        private opener: GroupOpenerService,
        private selector: SelectorService,
        private app: AppService,
        private config: ConfigService,
        private ngbModal: NgbModal,
    ) {
        super()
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
        const cfg = this.store.cfg
        const options: any[] = cfg.saved.map(s => ({
            name: s.name,
            description: `${s.tabs.length}개 탭`,
            group: '그룹 열기',
            color: s.color,
            weight: -10,
            callback: () => this.opener.openGroup(s.id, 'append'),
        }))
        options.push({
            name: '현재 모든 탭을 새 그룹으로 저장…',
            group: '저장',
            weight: 10,
            callback: async () => {
                const name = await prompt(this.ngbModal, '새 그룹 이름')
                if (name) {
                    await this.store.saveTabsAsGroup(name, [...this.app.tabs])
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
                    await this.store.remove(s.id)
                },
            })
        }
        await this.selector.show('Tab Groups', options).catch(() => null)
    }
}
