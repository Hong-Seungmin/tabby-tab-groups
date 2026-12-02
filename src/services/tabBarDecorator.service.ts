import { Injectable } from '@angular/core'
import { AppService } from 'tabby-core'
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
            const gid = this.runtime.groupIdOf(tabs[i])
            const group = gid ? this.runtime.groups.get(gid) : null
            const prev = i > 0 ? this.runtime.groupIdOf(tabs[i - 1]) : undefined
            const next = i < tabs.length - 1 ? this.runtime.groupIdOf(tabs[i + 1]) : undefined
            el.classList.toggle('tg-in-group', !!group)
            el.classList.toggle('tg-group-start', !!group && prev !== gid)
            el.classList.toggle('tg-group-end', !!group && next !== gid)
            if (group) {
                el.style.setProperty('--tg-color', group.color)
                el.setAttribute('data-tg-label', group.name)
                el.setAttribute('title', `[${group.name}] ${tabs[i].customTitle || tabs[i].title}`)
            } else {
                el.style.removeProperty('--tg-color')
                el.removeAttribute('data-tg-label')
            }
        })
    }
}
