import { Component } from '@angular/core'
import { ConfigService } from 'tabby-core'
import { GroupTab, SavedGroup, TabGroupsConfig } from '../models'
import { GroupActionsService } from '../services/groupActions.service'
import { GroupStoreService } from '../services/groupStore.service'
import { GroupTransferService } from '../services/groupTransfer.service'
import { SessionRestoreService, SessionHistoryEntry } from '../services/sessionRestore.service'
import { GROUP_COLOR_NAMES, GROUP_COLORS, needsStandby, uid } from '../util'

/** 그룹 관리 (F4): Settings → Tab Groups */
@Component({
    selector: 'tab-groups-manager',
    template: `
<div class="tg-manager">
    <h3 class="mb-3">Tab Groups</h3>

    <h5 class="mt-3">동작</h5>
    <div class="form-line">
        <div class="header">
            <div class="title">시작할 때</div>
            <div class="description">Tabby를 켤 때 무엇을 열지 정합니다</div>
        </div>
        <select class="form-control" [(ngModel)]="cfg.startupAction" (ngModelChange)="save()">
            <option value="restore">마지막 세션 복원</option>
            <option value="open-groups">지정한 그룹 열기</option>
            <option value="ask">물어보기</option>
            <option value="none">아무것도 하지 않음</option>
        </select>
    </div>
    <div class="form-line" *ngIf="cfg.startupAction === 'open-groups'">
        <div class="header">
            <div class="title">시작할 때 열 그룹</div>
        </div>
        <div class="d-flex flex-column">
            <label *ngFor="let g of store.saved" class="mb-1">
                <input type="checkbox" [checked]="isStartupGroup(g)" (change)="toggleStartupGroup(g)"> {{ g.name }}
            </label>
            <span *ngIf="!store.saved.length" class="text-muted">저장된 그룹이 없습니다</span>
        </div>
    </div>
    <div class="form-line">
        <div class="header">
            <div class="title">종료 시 그룹 저장</div>
            <div class="description">끌 때 열린 그룹의 현재 상태를 저장된 그룹에 반영합니다. 끄면 저장된 그룹은 직접 저장한 상태로 유지됩니다</div>
        </div>
        <toggle [(ngModel)]="cfg.saveGroupsOnExit" (ngModelChange)="save()"></toggle>
    </div>
    <div class="form-line">
        <div class="header">
            <div class="title">활성화할 때 연결</div>
            <div class="description">SSH·Telnet·Serial·관리자 권한 셸 탭은 대기 탭으로 열고, 그 탭을 처음 볼 때 연결·인증합니다</div>
        </div>
        <toggle [(ngModel)]="cfg.connectOnActivate" (ngModelChange)="save()"></toggle>
    </div>
    <div class="form-line">
        <div class="header">
            <div class="title">그룹 이동</div>
            <div class="description">그룹 첫 탭(이름표 있는 탭)을 끌면 그룹 전체가 함께 이동합니다</div>
        </div>
        <toggle [(ngModel)]="cfg.dragGroupByHead" (ngModelChange)="save()"></toggle>
    </div>
    <div class="form-line">
        <div class="header">
            <div class="title">마지막 세션에 화면 내용 포함</div>
            <div class="description">
                끄기 전 터미널에 보이던 내용(스크롤백)을 저장해 다시 열 때 위쪽에 보여 줍니다("History restored" 표시). 실행 중이던 프로그램은 되살리지 않습니다.
                SSH·Telnet 등 접속 탭은 Tabby 프로필의 "Clear terminal after connection"(기본 켜짐)이 연결 직후 화면을 지우므로, 이 내용을 남기려면 그 프로필 옵션을 꺼야 합니다.
                저장 용량이 커질 수 있습니다
            </div>
        </div>
        <toggle [(ngModel)]="cfg.keepScrollback" (ngModelChange)="save()"></toggle>
    </div>

    <h5 class="mt-4">저장된 그룹</h5>
    <div class="text-muted mb-2">목록 순서가 단축키 슬롯 1~9 순서입니다. 단축키는 Settings → Hotkeys에서 "Tab Groups"로 검색해 지정합니다.</div>
    <div *ngIf="!store.saved.length" class="text-muted">아직 저장된 그룹이 없습니다. 툴바의 Tab Groups 버튼이나 탭 우클릭 메뉴로 저장하세요.</div>

    <div class="tg-group card mb-2" *ngFor="let g of store.saved; let i = index">
        <div class="card-body p-2">
            <div class="d-flex align-items-center tg-row">
                <span class="tg-slot">{{ i < 9 ? i + 1 : '' }}</span>
                <select class="form-control tg-color" [ngModel]="g.color" (ngModelChange)="patch(g, { color: $event })" [style.border-left]="'6px solid ' + g.color" [style.color]="g.color">
                    <option *ngFor="let c of colors; let ci = index" [value]="c">● {{ colorNames[ci] }}</option>
                </select>
                <input class="form-control tg-name" [ngModel]="g.name" (change)="rename(g, $any($event.target).value)">
                <button class="btn btn-link" [class.text-warning]="g.favorite" (click)="patch(g, { favorite: !g.favorite })" title="즐겨찾기">{{ g.favorite ? '★' : '☆' }}</button>
                <select class="form-control tg-mode" [ngModel]="g.openMode || 'append'" (ngModelChange)="patch(g, { openMode: $event })" title="열기 방식">
                    <option value="append">추가해서 열기</option>
                    <option value="replace">교체해서 열기</option>
                </select>
                <span class="tg-count text-muted">{{ g.tabs.length }}개 탭</span>
                <button class="btn btn-secondary btn-sm" (click)="actions.open(g.id)">열기</button>
                <button class="btn btn-link btn-sm" [disabled]="i === 0" (click)="move(i, -1)" title="위로">▲</button>
                <button class="btn btn-link btn-sm" [disabled]="i === store.saved.length - 1" (click)="move(i, 1)" title="아래로">▼</button>
                <button class="btn btn-link btn-sm" (click)="expanded[g.id] = !expanded[g.id]">{{ expanded[g.id] ? '접기' : '탭 편집' }}</button>
                <button class="btn btn-link btn-sm" (click)="duplicate(g)">복제</button>
                <button class="btn btn-link btn-sm text-danger" (click)="remove(g)">삭제</button>
            </div>
            <div *ngIf="expanded[g.id]" class="mt-2 tg-tabs">
                <div class="d-flex align-items-center tg-row mb-1" *ngFor="let t of g.tabs; let j = index">
                    <span class="tg-swatch" [style.background]="t.token.tabColor || 'transparent'"></span>
                    <input class="form-control tg-tab-title" [ngModel]="tabTitle(t)" (change)="renameTab(g, j, $any($event.target).value)" placeholder="(자동 제목)" title="탭 이름 (비우면 Tabby 자동 제목)">
                    <select class="form-control tg-tab-color" [ngModel]="t.token.tabColor || ''" (ngModelChange)="recolorTab(g, j, $event)" [style.color]="t.token.tabColor || null" title="탭 색">
                        <option value="">색 없음</option>
                        <option *ngFor="let c of colors; let ci = index" [value]="c">● {{ colorNames[ci] }}</option>
                        <option *ngIf="t.token.tabColor && !colors.includes(t.token.tabColor)" [value]="t.token.tabColor">● 사용자 지정 ({{ t.token.tabColor }})</option>
                    </select>
                    <span class="text-muted tg-kind">{{ describe(t) }}</span>
                    <select class="form-control tg-connect" [ngModel]="t.connect" (ngModelChange)="patchTab(g, j, { connect: $event })" [disabled]="!needsConnect(t)">
                        <option value="on-activate">활성화할 때 연결</option>
                        <option value="immediate">바로 열기</option>
                    </select>
                    <button class="btn btn-link btn-sm" [disabled]="j === 0" (click)="moveTab(g, j, -1)">▲</button>
                    <button class="btn btn-link btn-sm" [disabled]="j === g.tabs.length - 1" (click)="moveTab(g, j, 1)">▼</button>
                    <button class="btn btn-link btn-sm text-danger" (click)="removeTab(g, j)">빼기</button>
                </div>
            </div>
        </div>
    </div>

    <h5 class="mt-4">가져오기 · 내보내기</h5>
    <div class="text-muted mb-2">저장된 그룹을 JSON으로 주고받습니다. 비밀번호는 들어가지 않습니다. 직접 작성할 때는 탭마다 <code>{{ profileExample }}</code>만 적어도 됩니다.</div>
    <div class="d-flex tg-row mb-2">
        <button class="btn btn-secondary btn-sm" (click)="transfer.exportToFile()">파일로 내보내기</button>
        <button class="btn btn-secondary btn-sm" (click)="transfer.copyToClipboard()">클립보드로 복사</button>
        <button class="btn btn-secondary btn-sm" (click)="transfer.importFromFile()">파일에서 가져오기</button>
        <button class="btn btn-secondary btn-sm" (click)="transfer.importFromClipboard()">클립보드에서 가져오기</button>
        <button class="btn btn-secondary btn-sm" (click)="transfer.createFromProfileGroup()">프로필 그룹으로 만들기</button>
    </div>

    <h5 class="mt-4">이전 세션 기록</h5>
    <div class="text-muted mb-2">종료할 때마다 저장된 세션입니다 (최근 {{ historySize }}개). 실수로 탭을 닫고 종료했을 때 되돌릴 수 있습니다.</div>
    <div *ngIf="!history.length" class="text-muted">기록이 없습니다.</div>
    <div class="d-flex align-items-center tg-row mb-1" *ngFor="let h of history; let k = index">
        <span class="tg-history">{{ h.savedAt | date:'yyyy-MM-dd HH:mm:ss' }}</span>
        <span class="text-muted">{{ h.tabCount }}개 탭 · 그룹 {{ h.groupNames.join(', ') || '없음' }}</span>
        <button class="btn btn-secondary btn-sm ms-auto" (click)="restoreHistory(k)">이 세션 열기</button>
    </div>
</div>
    `,
    styles: [`
        .tg-row { gap: 6px; flex-wrap: wrap }
        .tg-slot { width: 18px; text-align: center; font-weight: bold; opacity: .7 }
        .tg-color { width: 120px }
        .tg-name { flex: 1 1 180px; min-width: 140px }
        .tg-mode { width: 150px }
        .tg-connect { width: 170px }
        .tg-count, .tg-kind { min-width: 70px; font-size: 12px }
        .tg-tabs { padding-left: 24px }
        .tg-tab-title { flex: 1 1 200px }
        .tg-tab-color { width: 150px }
        .tg-swatch { width: 10px; height: 24px; border-radius: 2px; border: 1px solid rgba(128,128,128,.4) }
        .tg-history { font-family: monospace }
    `],
})
export class GroupManagerComponent {
    colors = GROUP_COLORS
    colorNames = GROUP_COLOR_NAMES
    /** 템플릿 안에 중괄호를 직접 쓰면 Angular가 ICU 문법으로 해석해 앱 시작이 실패하므로 값으로 넘긴다 */
    profileExample = '{"profile": "프로필 이름"}'
    expanded: Record<string, boolean> = {}
    history: SessionHistoryEntry[] = []
    historySize = 5

    constructor (
        public store: GroupStoreService,
        public actions: GroupActionsService,
        public transfer: GroupTransferService,
        private config: ConfigService,
        private sessionRestore: SessionRestoreService,
    ) {
        this.history = this.sessionRestore.listHistory()
    }

    get cfg (): TabGroupsConfig {
        return this.config.store.tabGroups
    }

    save (): void {
        this.config.save()
    }

    isStartupGroup (g: SavedGroup): boolean {
        return (this.cfg.startupGroups ?? []).includes(g.id)
    }

    toggleStartupGroup (g: SavedGroup): void {
        const list = this.cfg.startupGroups ?? []
        this.cfg.startupGroups = list.includes(g.id) ? list.filter(x => x !== g.id) : [...list, g.id]
        this.save()
    }

    patch (g: SavedGroup, patch: Partial<SavedGroup>): void {
        this.store.update(g.id, patch)
    }

    rename (g: SavedGroup, name: string): void {
        name = name.trim()
        if (name && name !== g.name) {
            this.store.update(g.id, { name })
        }
    }

    move (i: number, delta: number): void {
        const list = [...this.store.saved]
        const [item] = list.splice(i, 1)
        list.splice(i + delta, 0, item)
        this.store.replaceAll(list)
    }

    duplicate (g: SavedGroup): void {
        const copy: SavedGroup = JSON.parse(JSON.stringify(g))
        copy.id = uid()
        copy.name = `${g.name} 복사본`
        copy.createdAt = copy.updatedAt = new Date().toISOString()
        delete copy.lastUsedAt
        const list = [...this.store.saved]
        list.splice(list.indexOf(g) + 1, 0, copy)
        this.store.replaceAll(list)
    }

    async remove (g: SavedGroup): Promise<void> {
        await this.actions.confirmRemove(g)
    }

    tabTitle (t: GroupTab): string {
        return t.token.tabCustomTitle || ''
    }

    describe (t: GroupTab): string {
        const kinds = new Set<string>()
        const walk = (tok: any) => {
            if (tok?.profile) {
                kinds.add(`${tok.type.replace(/^app:|-tab$/g, '')}: ${tok.profile.name ?? ''}`)
            }
            ;(tok?.children ?? []).forEach(walk)
        }
        walk(t.token)
        const list = [...kinds]
        return list.length > 1 ? `분할 ${list.length}개 (${list.join(', ')})` : list[0] ?? t.token.type
    }

    needsConnect (t: GroupTab): boolean {
        return needsStandby(t.token)
    }

    private editTabs (g: SavedGroup, fn: (tabs: GroupTab[]) => GroupTab[]): void {
        const tabs = fn(JSON.parse(JSON.stringify(g.tabs)))
        const activeIndex = Math.min(g.activeIndex, Math.max(0, tabs.length - 1))
        this.store.update(g.id, { tabs, activeIndex })
    }

    /** 탭 색 (Tabby 탭 색과 같은 값. 그룹 색과는 따로 표시된다) */
    recolorTab (g: SavedGroup, j: number, color: string): void {
        this.editTabs(g, tabs => {
            if (color) {
                tabs[j].token.tabColor = color
            } else {
                delete tabs[j].token.tabColor
            }
            return tabs
        })
    }

    renameTab (g: SavedGroup, j: number, title: string): void {
        this.editTabs(g, tabs => {
            tabs[j].token.tabCustomTitle = title.trim()
            return tabs
        })
    }

    patchTab (g: SavedGroup, j: number, patch: Partial<GroupTab>): void {
        this.editTabs(g, tabs => {
            tabs[j] = { ...tabs[j], ...patch }
            return tabs
        })
    }

    moveTab (g: SavedGroup, j: number, delta: number): void {
        this.editTabs(g, tabs => {
            const [item] = tabs.splice(j, 1)
            tabs.splice(j + delta, 0, item)
            return tabs
        })
    }

    removeTab (g: SavedGroup, j: number): void {
        this.editTabs(g, tabs => tabs.filter((_, k) => k !== j))
    }

    async restoreHistory (k: number): Promise<void> {
        await this.sessionRestore.restoreFromHistory(k)
    }
}
