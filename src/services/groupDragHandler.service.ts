import { Injectable, NgZone } from '@angular/core'
import { AppService, BaseTabComponent, ConfigService } from 'tabby-core'
import { TabKitConfig } from '../models'
import { findMovedCandidates } from '../util'
import { AutoGroupService } from './autoGroup.service'
import { GroupRuntimeService } from './groupRuntime.service'
import { TabKitLogService } from './log.service'
import { TabOrderService } from './tabOrder.service'

/** pane 끌어내기가 끝난 뒤 Tabby의 후속 변경이 모두 끝나기를 기다리는 시간 */
const PANE_DRAG_SETTLE_MS = 150

/**
 * 그룹 이동 (F12).
 * Tabby 기본 드래그가 끝난 뒤 이동한 탭을 찾는다.
 * - 탭을 끌면(그룹 첫 탭 포함) 그 탭만 옮기고, Chrome 탭 그룹처럼 이웃 탭에 따라 합류·이탈을 정한다.
 * - 그룹 전체 이동은 그룹 이름표를 끄는 GroupLabelDragService가 맡는다.
 *
 * 이웃한 두 탭이 자리를 바꾸면 "X가 왼쪽으로"와 "A가 오른쪽으로"가 같은 결과라 순서만으로는
 * 누가 끌렸는지 알 수 없다. 그래서 탭 머리를 누른 순간 그 탭을 기록해 두고 판정에 쓴다.
 */
@Injectable({ providedIn: 'root' })
export class GroupDragHandler {
    private installed = false
    /** 분할 탭의 pane을 끌어내는 중 (탭바에 없던 탭이 새 탭이 된다) */
    private paneDrag: { before: BaseTabComponent[], finishing: boolean } | null = null
    /** 마지막으로 마우스를 누른 탭 (드래그 대상 판정용) */
    private pressedTab: BaseTabComponent | null = null

    constructor (
        private app: AppService,
        private config: ConfigService,
        private runtime: GroupRuntimeService,
        private tabOrder: TabOrderService,
        private logger: TabKitLogService,
        private autoGroup: AutoGroupService,
        private zone: NgZone,
    ) { }

    private get cfg (): TabKitConfig {
        return this.config.store.tabkit
    }

    install (): void {
        if (this.installed) {
            return
        }
        this.installed = true
        this.app.tabsChanged$.subscribe(() => this.onTabsChanged())
        // Tabby가 탭·pane 드래그의 시작(탭)과 끝(null)을 알린다
        this.app.tabDragActive$.subscribe(tab => {
            if (tab && !this.app.tabs.includes(tab)) {
                this.paneDrag = { before: [...this.app.tabs], finishing: false }
                this.autoGroup.paneDragging = true
            } else if (!tab && this.paneDrag && !this.paneDrag.finishing) {
                // Tabby는 드래그 종료(null)를 탭 배열을 마지막으로 옮기기 "전"에 한 번, 끝난 뒤 한 번 더 알린다.
                // 모든 변경이 끝난 뒤 한 번만 정리하도록 잠시 기다린다 (그동안 들어오는 변경은 무시)
                this.paneDrag.finishing = true
                const before = this.paneDrag.before
                setTimeout(() => {
                    this.paneDrag = null
                    this.autoGroup.paneDragging = false
                    try {
                        this.finishPaneDrag(before)
                    } catch (e) {
                        console.error('[tabkit] pane drag cleanup failed', e)
                        this.tabOrder.resync()
                    }
                }, PANE_DRAG_SETTLE_MS)
            }
        })
        // 누른 탭만 기록하므로 Angular 영역 밖에서 듣는다 (불필요한 화면 갱신 방지)
        this.zone.runOutsideAngular(() => {
            document.addEventListener('mousedown', e => this.onPointerDown(e), true)
            document.addEventListener('touchstart', e => this.onPointerDown(e), true)
        })
    }

    private onPointerDown (event: Event): void {
        const header = (event.target as HTMLElement | null)?.closest?.('tab-header')
        if (!header) {
            return
        }
        const headers = Array.from(document.querySelectorAll('app-root .tabs > tab-header'))
            .filter(h => !h.classList.contains('ng-animating'))
        const index = headers.indexOf(header)
        this.pressedTab = index >= 0 && headers.length === this.app.tabs.length ? this.app.tabs[index] : null
    }

    /** 이동 후보 중 실제로 끌린 탭을 고른다 */
    private pickMoved (before: BaseTabComponent[], after: BaseTabComponent[]): BaseTabComponent | null {
        const candidates = findMovedCandidates(before, after)
        if (!candidates.length) {
            return null
        }
        const pressed = this.pressedTab
        this.pressedTab = null
        if (pressed && candidates.includes(pressed)) {
            return pressed
        }
        return candidates[0]
    }

    private onTabsChanged (): void {
        if (this.tabOrder.isSuspended || this.paneDrag) {
            // pane 끌어내기 중에는 Tabby가 탭 배열을 여러 번 바꾼다. 끝난 뒤 finishPaneDrag에서 한 번에 정리한다
            return
        }
        const before = this.tabOrder.lastOrder
        const after = [...this.app.tabs]
        const moved = this.pickMoved(before, after)
        if (moved) {
            if (this.handleMove(moved, before, after)) {
                return
            }
        } else {
            this.joinNewTabs(before, after)
        }
        this.tabOrder.resync()
        this.runtime.normalize()
    }

    /**
     * 접힌 그룹은 한 덩어리다. 탭이 접힌 그룹 안(숨은 탭 사이)에 떨어졌다면 그룹에 넣지 않고
     * 원래 그룹보다 왼쪽에서 왔으면 그룹 뒤로, 오른쪽에서 왔으면 그룹 앞으로 옮긴 순서를 돌려준다.
     */
    private outOfCollapsed (tab: BaseTabComponent, before: BaseTabComponent[], after: BaseTabComponent[]): BaseTabComponent[] | null {
        const i = after.indexOf(tab)
        const left = after[i - 1] ? this.runtime.groupIdOf(after[i - 1]) : undefined
        const right = after[i + 1] ? this.runtime.groupIdOf(after[i + 1]) : undefined
        if (!left || left !== right || left === this.runtime.groupIdOf(tab) || !this.runtime.groups.get(left)?.collapsed) {
            return null
        }
        const members = after.filter(t => this.runtime.groupIdOf(t) === left)
        const fromLeft = before.includes(tab) ? before.indexOf(tab) < before.indexOf(members[0]) : true
        const order = after.filter(t => t !== tab)
        const at = fromLeft ? order.indexOf(members[members.length - 1]) + 1 : order.indexOf(members[0])
        order.splice(at, 0, tab)
        this.logger.log('kept-out-of-collapsed', { group: this.runtime.groups.get(left)?.name, after: fromLeft })
        return order
    }

    /** @returns 순서를 다시 적용했으면 true */
    private handleMove (moved: BaseTabComponent, before: BaseTabComponent[], after: BaseTabComponent[]): boolean {
        const fixed = this.outOfCollapsed(moved, before, after)
        if (fixed) {
            this.tabOrder.applyOrder(fixed)
            after = fixed
        }
        const gid = this.runtime.groupIdOf(moved)
        const i = after.indexOf(moved)
        const left = after[i - 1] ? this.runtime.groupIdOf(after[i - 1]) : undefined
        const right = after[i + 1] ? this.runtime.groupIdOf(after[i + 1]) : undefined
        if (left && left === right) {
            this.runtime.assign(moved, left)
            this.logger.log('tab-joined-group', { group: this.runtime.groups.get(left)?.name })
        } else if (gid && left !== gid && right !== gid) {
            this.runtime.assign(moved, null)
            this.logger.log('tab-left-group', { group: this.runtime.groups.get(gid)?.name })
        }
        return false
    }

    /**
     * 분할 탭의 pane을 탭바로 끌어내 새 탭이 된 뒤 정리한다.
     * Tabby 1.0.234는 이때 탭 배열에서 pane의 원래 위치(분할 안의 순서)를 탭 순서로 착각해
     * 엉뚱한 탭 하나를 놓은 자리로 옮긴다. 그 탭을 제자리로 돌리고 새 탭을 놓은 자리에 넣는다.
     * (이 정리를 하지 않으면 엉뚱하게 옮겨진 탭이 "그룹 밖으로 끌려 나간" 것으로 판정돼 그룹에서 빠졌다)
     */
    private finishPaneDrag (before: BaseTabComponent[]): void {
        const after = [...this.app.tabs]
        const created = after.filter(t => !before.includes(t))
        const beforeExisting = before.filter(t => after.includes(t))
        const afterExisting = after.filter(t => before.includes(t))
        let order = after
        if (created.length === 1) {
            const moved = findMovedCandidates(beforeExisting, afterExisting)[0]
            if (moved) {
                const dropIndex = Math.min(after.indexOf(moved), beforeExisting.length)
                order = [...beforeExisting]
                order.splice(dropIndex, 0, created[0])
                this.logger.log('pane-out-order-fixed', { misplaced: moved.customTitle || moved.title, at: dropIndex })
            }
        }
        if (order.some((t, i) => this.app.tabs[i] !== t)) {
            this.tabOrder.applyOrder(order)
        }
        // 새 탭은 같은 그룹 탭 사이에 놓였을 때만 그 그룹에 들어간다
        this.joinNewTabs(beforeExisting, [...this.app.tabs])
        this.tabOrder.resync()
        this.runtime.normalize()
    }

    /** 새로 열린 탭이 그룹 한가운데에 들어갔다면 그 그룹에 합류시킨다 */
    private joinNewTabs (before: BaseTabComponent[], after: BaseTabComponent[]): void {
        for (const tab of after) {
            if (before.includes(tab) || this.runtime.groupIdOf(tab)) {
                continue
            }
            const fixed = this.outOfCollapsed(tab, before, after)
            if (fixed) {
                this.tabOrder.applyOrder(fixed)
                after = fixed
                continue
            }
            const i = after.indexOf(tab)
            const left = after[i - 1] ? this.runtime.groupIdOf(after[i - 1]) : undefined
            const right = after[i + 1] ? this.runtime.groupIdOf(after[i + 1]) : undefined
            if (left && left === right) {
                this.runtime.assign(tab, left)
            }
        }
    }

}
