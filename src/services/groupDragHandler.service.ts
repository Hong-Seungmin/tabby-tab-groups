import { Injectable } from '@angular/core'
import { AppService, BaseTabComponent, ConfigService } from 'tabby-core'
import { TabKitConfig } from '../models'
import { findMovedCandidates } from '../util'
import { GroupRuntimeService } from './groupRuntime.service'
import { TabKitLogService } from './log.service'
import { TabOrderService } from './tabOrder.service'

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
    /** 마지막으로 마우스를 누른 탭 (드래그 대상 판정용) */
    private pressedTab: BaseTabComponent | null = null

    constructor (
        private app: AppService,
        private config: ConfigService,
        private runtime: GroupRuntimeService,
        private tabOrder: TabOrderService,
        private logger: TabKitLogService,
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
        document.addEventListener('mousedown', e => this.onPointerDown(e), true)
        document.addEventListener('touchstart', e => this.onPointerDown(e), true)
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
        if (this.tabOrder.isSuspended) {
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

    /** @returns 순서를 다시 적용했으면 true */
    private handleMove (moved: BaseTabComponent, before: BaseTabComponent[], after: BaseTabComponent[]): boolean {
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

    /** 새로 열린 탭이 그룹 한가운데에 들어갔다면 그 그룹에 합류시킨다 */
    private joinNewTabs (before: BaseTabComponent[], after: BaseTabComponent[]): void {
        for (const tab of after) {
            if (before.includes(tab) || this.runtime.groupIdOf(tab)) {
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
