import { Injectable, NgZone } from '@angular/core'
import { Subject } from 'rxjs'
import { AppService, BaseTabComponent } from 'tabby-core'
import { GroupRuntimeService } from './groupRuntime.service'
import { TabKitLogService } from './log.service'

/** 연결 상태를 살피는 주기 */
const POLL_MS = 2000

/**
 * 끊긴 연결 감시 (SSH·Telnet·Serial 등 Tabby가 다시 연결할 수 있는 탭).
 * 한 번 연결됐다가 지금 연결이 없는 pane을 "끊김"으로 센다. 처음 연결 중인 탭과 대기 탭은 세지 않는다.
 * 터미널에는 아무것도 보내지 않고 Tabby 탭 객체의 상태만 읽는다. Angular 영역 밖에서 돈다.
 */
@Injectable({ providedIn: 'root' })
export class ConnectionWatchService {
    /** 그룹별 끊긴 pane 수가 바뀌면 알린다 */
    readonly changed$ = new Subject<void>()
    private installed = false
    private wasOpen = new WeakSet<any>()
    private counts = new Map<string, number>()

    constructor (
        private app: AppService,
        private runtime: GroupRuntimeService,
        private logger: TabKitLogService,
        private zone: NgZone,
    ) { }

    install (): void {
        if (this.installed) {
            return
        }
        this.installed = true
        this.zone.runOutsideAngular(() => setInterval(() => this.poll(), POLL_MS))
    }

    /** 다시 연결할 수 있는 탭(pane)인지 */
    isConnectable (pane: any): boolean {
        return typeof pane?.reconnect === 'function' && 'session' in pane
    }

    /** 한 번 연결됐다가 지금 끊긴 pane인지 */
    isDisconnected (pane: any): boolean {
        if (!this.isConnectable(pane)) {
            return false
        }
        if (pane.session?.open) {
            this.wasOpen.add(pane)
            return false
        }
        return this.wasOpen.has(pane)
    }

    panesOf (tab: BaseTabComponent): any[] {
        return typeof (tab as any).getAllTabs === 'function' ? (tab as any).getAllTabs() : [tab]
    }

    /** 그룹의 끊긴 pane 목록 */
    disconnectedIn (groupId: string): any[] {
        return this.runtime.groupMembers(groupId).flatMap(t => this.panesOf(t)).filter(p => this.isDisconnected(p))
    }

    countFor (groupId: string): number {
        return this.counts.get(groupId) ?? 0
    }

    reconnectGroup (groupId: string): number {
        const panes = this.disconnectedIn(groupId)
        for (const p of panes) {
            p.reconnect()
        }
        this.logger.log('group-reconnect', { group: this.runtime.groups.get(groupId)?.name, panes: panes.length })
        setTimeout(() => this.poll(), 300)
        return panes.length
    }

    /** 끊긴 pane을 닫는다. 분할 탭 안의 pane은 그 pane만 닫힌다 */
    closeDisconnected (groupId: string): number {
        const panes = this.disconnectedIn(groupId)
        for (const p of panes) {
            p.destroy()
        }
        this.logger.log('group-close-disconnected', { group: this.runtime.groups.get(groupId)?.name, panes: panes.length })
        setTimeout(() => this.poll(), 300)
        return panes.length
    }

    poll (): void {
        const next = new Map<string, number>()
        for (const tab of this.app.tabs) {
            const panes = this.panesOf(tab)
            const dead = panes.filter(p => this.isDisconnected(p)).length
            const gid = this.runtime.groupIdOf(tab)
            if (gid && dead) {
                next.set(gid, (next.get(gid) ?? 0) + dead)
            }
        }
        const same = next.size === this.counts.size && [...next].every(([k, v]) => this.counts.get(k) === v)
        if (!same) {
            this.counts = next
            this.changed$.next()
        }
    }
}
