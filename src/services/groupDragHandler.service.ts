import { Injectable } from '@angular/core'
import { AppService, BaseTabComponent, ConfigService } from 'tabby-core'
import { TabGroupsConfig } from '../models'
import { findMovedItem } from '../util'
import { GroupRuntimeService } from './groupRuntime.service'
import { TabGroupsLogService } from './log.service'
import { TabOrderService } from './tabOrder.service'

/**
 * 그룹 이동 (F12).
 * Tabby 기본 드래그가 끝난 뒤 이동한 탭을 찾는다.
 * - 그룹 첫 탭이면 나머지 멤버를 바로 뒤로 붙여 그룹 전체를 옮긴다.
 * - 아니면 Chrome 탭 그룹처럼 이웃 탭에 따라 합류·이탈을 정한다.
 */
@Injectable({ providedIn: 'root' })
export class GroupDragHandler {
    private installed = false

    constructor (
        private app: AppService,
        private config: ConfigService,
        private runtime: GroupRuntimeService,
        private tabOrder: TabOrderService,
        private logger: TabGroupsLogService,
    ) { }

    private get cfg (): TabGroupsConfig {
        return this.config.store.tabGroups
    }

    install (): void {
        if (this.installed) {
            return
        }
        this.installed = true
        this.app.tabsChanged$.subscribe(() => this.onTabsChanged())
    }

    private onTabsChanged (): void {
        if (this.tabOrder.isSuspended) {
            return
        }
        const before = this.tabOrder.lastOrder
        const after = [...this.app.tabs]
        const moved = findMovedItem(before, after)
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
        const isHead = gid && before.find(t => this.runtime.groupIdOf(t) === gid) === moved
        const memberCount = gid ? before.filter(t => this.runtime.groupIdOf(t) === gid).length : 0
        if (gid && isHead && memberCount > 1 && this.cfg.dragGroupByHead) {
            const others = before.filter(t => t !== moved && this.runtime.groupIdOf(t) === gid)
            const order = after.filter(t => !others.includes(t))
            order.splice(order.indexOf(moved) + 1, 0, ...others)
            this.logger.log('group-dragged', { group: this.runtime.groups.get(gid)?.name })
            this.tabOrder.applyOrder(this.pushOutOfForeignGroup(order, gid))
            this.runtime.normalize()
            return true
        }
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

    /** 그룹을 다른 그룹 한가운데에 놓았다면 그 그룹 뒤로 밀어낸다 */
    private pushOutOfForeignGroup (order: BaseTabComponent[], gid: string): BaseTabComponent[] {
        const members = order.filter(t => this.runtime.groupIdOf(t) === gid)
        const start = order.indexOf(members[0])
        const left = order[start - 1] ? this.runtime.groupIdOf(order[start - 1]) : undefined
        const right = order[start + members.length] ? this.runtime.groupIdOf(order[start + members.length]) : undefined
        if (!left || left !== right || left === gid) {
            return order
        }
        const rest = order.filter(t => !members.includes(t))
        const foreign = rest.filter(t => this.runtime.groupIdOf(t) === left)
        rest.splice(rest.indexOf(foreign[foreign.length - 1]) + 1, 0, ...members)
        return rest
    }
}
