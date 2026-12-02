import { Injectable, NgZone } from '@angular/core'
import { AppService, BaseTabComponent, ConfigService } from 'tabby-core'
import { TabKitConfig } from '../models'
import { GroupRuntimeService } from './groupRuntime.service'
import { TabKitLogService } from './log.service'
import { LabelPointerDown, TabBarDecorator } from './tabBarDecorator.service'
import { TabOrderService } from './tabOrder.service'

/** 이 거리 이상 움직여야 끌기로 본다 (그 전에 놓으면 클릭 = 접기/펼치기) */
const DRAG_THRESHOLD = 5
/** 이웃 덩어리 크기(접힌 그룹은 이름표 길이)의 이 비율만큼 파고들면 자리를 바꾼다 */
const SWAP_RATIO = 0.4

/** 탭바의 한 덩어리: 그룹 밖의 탭 하나 또는 그룹 하나 */
interface Unit {
    groupId: string | null
    tabs: BaseTabComponent[]
    headers: HTMLElement[]
    label: HTMLElement | null
    /** 이 덩어리가 차지하는 구간 (이름표·앞 간격 포함) */
    start: number
    end: number
}

interface DragState {
    groupId: string
    startPos: number
    vertical: boolean
    units: Unit[]
    index: number
    span: number
    target: number
}

/**
 * 그룹 이름표로 그룹 전체를 옮긴다.
 * Tabby 기본 탭 드래그(cdk)는 탭 하나만 옮기므로, 그룹은 플러그인이 직접 끈다.
 * - 다른 그룹은 하나의 덩어리로 다룬다: 놓을 자리는 "덩어리 사이"뿐이라 다른 그룹 안으로 끼어들지 않는다.
 * - 끄는 동안 그룹 전체(이름표+탭)가 포인터를 따라 움직이고, 다른 덩어리들이 비켜서서 놓일 자리를 미리 보여 준다.
 * - 움직이지 않고 놓으면 클릭으로 보고 접기/펼치기를 한다.
 */
@Injectable({ providedIn: 'root' })
export class GroupLabelDragService {
    private installed = false
    private pending: { groupId: string, x: number, y: number } | null = null
    private drag: DragState | null = null

    constructor (
        private app: AppService,
        private config: ConfigService,
        private runtime: GroupRuntimeService,
        private tabOrder: TabOrderService,
        private decorator: TabBarDecorator,
        private logger: TabKitLogService,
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
        this.decorator.labelPointerDown$.subscribe(e => this.onDown(e))
        // 전역 리스너는 Angular 영역 밖에 둔다. 영역 안에 두면 마우스가 움직일 때마다 화면 갱신(변경 감지)이 돈다.
        // 실제로 상태를 바꿀 때만 영역 안으로 들어간다.
        this.zone.runOutsideAngular(() => {
            window.addEventListener('mousemove', e => this.onMove(e), true)
            window.addEventListener('mouseup', e => {
                if (this.drag || this.pending) {
                    this.zone.run(() => this.onUp(e))
                }
            }, true)
            window.addEventListener('keydown', e => {
                if (e.key === 'Escape' && this.drag) {
                    this.zone.run(() => this.finish(false))
                }
            }, true)
            window.addEventListener('blur', () => this.drag && this.zone.run(() => this.finish(false)))
        })
    }

    private onDown ({ groupId, event }: LabelPointerDown): void {
        this.pending = { groupId, x: event.clientX, y: event.clientY }
    }

    private onMove (e: MouseEvent): void {
        if (this.pending && !this.drag) {
            const moved = Math.hypot(e.clientX - this.pending.x, e.clientY - this.pending.y)
            if (moved >= DRAG_THRESHOLD && this.cfg.dragGroupByHead) {
                const groupId = this.pending.groupId
                this.zone.run(() => this.begin(groupId, e))
            }
        }
        if (this.drag) {
            e.preventDefault()
            this.update(e)
        }
    }

    private onUp (e: MouseEvent): void {
        if (this.drag) {
            e.preventDefault()
            e.stopPropagation()
            this.finish(true)
        } else if (this.pending) {
            // 끌지 않고 놓았으면 클릭: 접기/펼치기
            this.runtime.toggleCollapsed(this.pending.groupId)
        }
        this.pending = null
    }

    private begin (groupId: string, e: MouseEvent): void {
        const headers = this.decorator.headers()
        if (!headers) {
            this.pending = null
            return
        }
        const vertical = this.decorator.vertical
        const units = this.buildUnits(headers, vertical)
        const index = units.findIndex(u => u.groupId === groupId)
        if (index < 0) {
            this.pending = null
            return
        }
        const next = units[index + 1]
        const span = next ? next.start - units[index].start : units[index].end - units[index].start + 6
        this.drag = {
            groupId,
            startPos: vertical ? this.pending!.y : this.pending!.x,
            vertical,
            units,
            index,
            span,
            target: index,
        }
        this.decorator.frozen = true
        for (const u of units) {
            for (const h of u.headers) {
                h.classList.add(u === units[index] ? 'tk-drag-src' : 'tk-shift')
            }
        }
        units[index].label?.classList.add('tk-dragging')
        document.body.style.cursor = 'grabbing'
        this.update(e)
    }

    /** 탭바를 덩어리(그룹 밖 탭 하나 / 그룹 하나)로 나눈다 */
    private buildUnits (headers: HTMLElement[], vertical: boolean): Unit[] {
        const tabs = this.app.tabs
        const units: Unit[] = []
        tabs.forEach((tab, i) => {
            const gid = this.runtime.groupIdOf(tab) ?? null
            const last = units[units.length - 1]
            if (gid && last && last.groupId === gid) {
                last.tabs.push(tab)
                last.headers.push(headers[i])
            } else {
                units.push({ groupId: gid, tabs: [tab], headers: [headers[i]], label: gid ? this.decorator.labelOf(gid) : null, start: 0, end: 0 })
            }
        })
        for (const u of units) {
            const rects = u.headers.map(h => h.getBoundingClientRect()).filter(r => r.width > 0 || r.height > 0)
            const lr = u.label?.getBoundingClientRect()
            const lo = (r: DOMRect) => vertical ? r.top : r.left
            const hi = (r: DOMRect) => vertical ? r.bottom : r.right
            const starts = [...rects.map(lo), ...lr ? [lo(lr)] : []]
            const ends = [...rects.map(hi), ...lr ? [hi(lr)] : []]
            u.start = Math.min(...starts)
            u.end = Math.max(...ends)
        }
        return units
    }

    private update (e: MouseEvent): void {
        const d = this.drag!
        const pos = d.vertical ? e.clientY : e.clientX
        const delta = pos - d.startPos
        const dragged = d.units[d.index]
        const draggedStart = dragged.start + delta
        const draggedEnd = dragged.end + delta
        const others = d.units.filter((_, k) => k !== d.index)
        // 놓일 자리: 끄는 그룹의 앞쪽 끝이 이웃 덩어리 안으로 그 크기의 SWAP_RATIO만큼 들어가면 그 덩어리를 넘어간 것으로 본다.
        // (중심 기준이면 긴 그룹일수록 훨씬 멀리 끌어야 해서, 그룹 길이에 따라 앞으로 못 가는 문제가 있었다)
        let target = 0
        for (const u of others) {
            const k = d.units.indexOf(u)
            const size = u.end - u.start
            if (k < d.index) {
                // 앞쪽 덩어리: 끄는 그룹의 왼쪽(위쪽) 끝이 그 덩어리 오른쪽 끝에서 40% 안으로 들어오면 그 앞으로 간다
                const passed = draggedStart < u.end - size * SWAP_RATIO
                if (!passed) {
                    target++
                }
            } else {
                // 뒤쪽 덩어리: 끄는 그룹의 오른쪽(아래쪽) 끝이 그 덩어리 왼쪽 끝에서 40% 안으로 들어오면 그 뒤로 간다
                const passed = draggedEnd > u.start + size * SWAP_RATIO
                if (passed) {
                    target++
                }
            }
        }
        d.target = target
        const axis = d.vertical ? 'translateY' : 'translateX'
        others.forEach((u, j) => {
            const k = d.units.indexOf(u)
            let shift = 0
            if (k < d.index && j >= target) {
                shift = d.span
            } else if (k > d.index && j < target) {
                shift = -d.span
            }
            const t = shift ? `${axis}(${shift}px)` : ''
            for (const h of u.headers) {
                h.style.transform = t
            }
            if (u.label) {
                u.label.style.transform = t
            }
        })
        const t = `${axis}(${delta}px)`
        for (const h of dragged.headers) {
            h.style.transform = t
        }
        if (dragged.label) {
            dragged.label.style.transform = t
        }
    }

    private finish (apply: boolean): void {
        const d = this.drag!
        this.drag = null
        this.pending = null
        document.body.style.cursor = ''
        for (const u of d.units) {
            for (const h of u.headers) {
                h.classList.remove('tk-drag-src', 'tk-shift')
                h.style.transform = ''
            }
            if (u.label) {
                u.label.classList.remove('tk-dragging')
                u.label.style.transform = ''
            }
        }
        this.decorator.frozen = false
        if (apply && d.target !== d.index) {
            const others = d.units.filter((_, k) => k !== d.index)
            others.splice(d.target, 0, d.units[d.index])
            const order = others.flatMap(u => u.tabs)
            this.tabOrder.applyOrder(order)
            this.runtime.normalize()
            this.logger.log('group-dragged', { group: this.runtime.groups.get(d.groupId)?.name, to: d.target })
        }
        this.decorator.queue()
    }
}
