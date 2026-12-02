import { Injectable, NgZone } from '@angular/core'
import { AppService } from 'tabby-core'
import { OpenGroup } from '../models'
import { GROUP_STYLE } from '../style'
import { GroupRuntimeService } from './groupRuntime.service'

/** Tabby 탭바 DOM 선택자. Tabby 버전이 바뀌면 이 두 곳만 점검한다 */
const TABS_CONTAINER = 'app-root .tabs'
const TAB_HEADERS = 'app-root .tabs > tab-header'

/**
 * 그룹 표시 (F11).
 * Tabby 탭바에는 꾸미기 API가 없어 tab-header DOM에 class·CSS 변수를 달고 전용 스타일시트를 주입한다.
 */
@Injectable({ providedIn: 'root' })
export class TabBarDecorator {
    private queued = false
    private installed = false

    constructor (
        private app: AppService,
        private runtime: GroupRuntimeService,
        private zone: NgZone,
    ) { }

    install (): void {
        if (this.installed) {
            return
        }
        this.installed = true
        const style = document.createElement('style')
        style.id = 'tab-groups-style'
        style.textContent = GROUP_STYLE
        document.head.appendChild(style)

        this.runtime.changed$.subscribe(() => this.queue())
        this.app.tabsChanged$.subscribe(() => this.queue())
        // 접힌 그룹의 숨겨진 탭이 (단축키 등으로) 활성화되면 그룹을 펼친다
        this.app.activeTabChange$.subscribe(tab => {
            if (tab && this.runtime.isHidden(tab)) {
                this.runtime.setCollapsed(this.runtime.groupIdOf(tab)!, false)
            }
            this.queue()
        })

        const observer = new MutationObserver(() => this.queue())
        const attach = () => {
            const el = document.querySelector(TABS_CONTAINER)
            if (el) {
                observer.observe(el, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] })
                this.queue()
            } else {
                setTimeout(attach, 500)
            }
        }
        attach()
    }

    queue (): void {
        if (this.queued) {
            return
        }
        this.queued = true
        requestAnimationFrame(() => {
            this.queued = false
            this.decorate()
        })
    }

    /** 애니메이션으로 사라지는 중인 요소는 순서가 어긋날 수 있어 개수가 맞을 때만 적용한다 */
    private decorate (): void {
        const headers = Array.from(document.querySelectorAll<HTMLElement>(TAB_HEADERS))
            .filter(h => !h.classList.contains('ng-animating') && h.style.display !== 'none')
        const tabs = this.app.tabs
        if (headers.length !== tabs.length) {
            setTimeout(() => this.queue(), 150)
            return
        }
        headers.forEach((el, i) => {
            const tab = tabs[i]
            const gid = this.runtime.groupIdOf(tab)
            const group = gid ? this.runtime.groups.get(gid) : null
            const prev = i > 0 ? this.runtime.groupIdOf(tabs[i - 1]) : undefined
            const next = i < tabs.length - 1 ? this.runtime.groupIdOf(tabs[i + 1]) : undefined
            const isStart = !!group && prev !== gid
            const hidden = !!group && this.runtime.isHidden(tab)
            const collapsedHead = !!group?.collapsed && isStart
            setClass(el, 'tg-in-group', !!group)
            setClass(el, 'tg-group-start', isStart)
            setClass(el, 'tg-group-end', !!group && next !== gid)
            setClass(el, 'tg-hidden', hidden)
            setClass(el, 'tg-collapsed', collapsedHead)
            if (group) {
                if (el.style.getPropertyValue('--tg-color') !== group.color) {
                    el.style.setProperty('--tg-color', group.color)
                }
                const title = `[${group.name}] ${tab.customTitle || tab.title}`
                if (el.getAttribute('title') !== title) {
                    el.setAttribute('title', title)
                }
            } else {
                el.style.removeProperty('--tg-color')
            }
            this.updateChip(el, isStart ? group! : null)
        })
    }

    /** 그룹 첫 탭에 이름표를 단다. 클릭하면 그룹을 접거나 편다 */
    private updateChip (el: HTMLElement, group: OpenGroup | null): void {
        let chip = el.querySelector<HTMLElement>(':scope > .tg-chip')
        if (!group) {
            chip?.remove()
            return
        }
        if (!chip) {
            chip = document.createElement('span')
            chip.className = 'tg-chip'
            // 탭 선택·드래그 시작으로 이어지지 않게 막는다
            chip.addEventListener('mousedown', e => e.stopPropagation())
            chip.addEventListener('click', e => {
                e.stopPropagation()
                e.preventDefault()
                const id = chip!.dataset.groupId
                if (id) {
                    this.zone.run(() => this.runtime.toggleCollapsed(id))
                }
            })
            el.prepend(chip)
        }
        const count = this.runtime.groupMembers(group.instanceId).length
        const text = group.collapsed ? `▸ ${group.name} (${count})` : group.name
        if (chip.textContent !== text) {
            chip.textContent = text
        }
        chip.dataset.groupId = group.instanceId
        chip.title = group.collapsed ? '클릭하면 그룹을 펼칩니다' : '클릭하면 그룹을 접습니다'
    }
}

/** 값이 같으면 DOM을 건드리지 않는다 (MutationObserver가 다시 깨어나지 않도록) */
function setClass (el: HTMLElement, name: string, on: boolean): void {
    if (el.classList.contains(name) !== on) {
        el.classList.toggle(name, on)
    }
}
