import { Injectable, NgZone } from '@angular/core'
import { Subscription } from 'rxjs'
import { AppService, BaseTabComponent, ConfigService } from 'tabby-core'
import { ToolbarConfig } from '../models'
import { GroupRuntimeService } from './groupRuntime.service'

/** 이름 형식에 쓸 수 있는 변수 */
export const TOOLBAR_VARIABLES: { key: string, label: string }[] = [
    { key: 'name', label: '프로필 이름' },
    { key: 'title', label: '탭 이름' },
    { key: 'group', label: '그룹 이름' },
    { key: 'user', label: '사용자' },
    { key: 'host', label: '호스트' },
    { key: 'port', label: '포트' },
]

/** 기본 이름 형식 미리 정해 둔 것 (빈 글자 = Tabby 원래 이름) */
export const TOOLBAR_PRESETS: { value: string, label: string }[] = [
    { value: '', label: 'Tabby 원래 이름' },
    { value: '{name}', label: '프로필 이름' },
    { value: '{title}', label: '탭 이름' },
    { value: '{name} ({user}@{host})', label: '프로필 이름 (사용자@호스트)' },
    { value: '{title} - {host}', label: '탭 이름 - 호스트' },
]

/** 우리가 넣은 이름 요소와 숨긴 원래 요소를 구분하는 class */
const OWN_CLASS = 'tk-toolbar-name'
const HIDDEN_CLASS = 'tk-toolbar-orig'

/**
 * 터미널 툴바 이름 바꾸기.
 * SSH·Telnet·Serial 탭 위쪽 툴바에는 연결 정보(root@10.0.0.1:22 등)가 이름으로 표시된다.
 * Tabby 템플릿은 바꿀 수 없으므로 원래 이름 요소(<strong>)를 숨기고 그 앞에 우리 요소를 넣는다.
 * Angular가 원래 요소를 계속 갱신해도 우리 요소는 건드리지 않는다. 기능을 끄면 원래대로 돌린다.
 * DOM만 다루므로 Angular 영역 밖에서 돈다.
 */
@Injectable({ providedIn: 'root' })
export class ToolbarNameService {
    private installed = false
    private queued = false
    private titleSubs = new Map<BaseTabComponent, Subscription>()

    constructor (
        private app: AppService,
        private config: ConfigService,
        private runtime: GroupRuntimeService,
        private zone: NgZone,
    ) { }

    private get cfg (): ToolbarConfig {
        return this.config.store.tabkit.toolbar
    }

    install (): void {
        if (this.installed) {
            return
        }
        this.installed = true
        this.app.tabsChanged$.subscribe(() => this.queue())
        this.app.tabOpened$.subscribe(() => this.queue())
        this.app.activeTabChange$.subscribe(() => this.queue())
        this.config.changed$.subscribe(() => this.queue())
        this.runtime.changed$.subscribe(() => this.queue())
        this.queue()
    }

    queue (): void {
        if (this.queued) {
            return
        }
        this.queued = true
        this.zone.runOutsideAngular(() => setTimeout(() => {
            this.queued = false
            this.applyAll()
        }, 50))
    }

    /** 형식에 변수를 채운다. 값이 없는 변수는 빈 글자 */
    format (template: string, vars: Record<string, string>): string {
        return template.replace(/\{(\w+)\}/g, (all, key: string) => key in vars ? vars[key] : all).trim()
    }

    /** 이 터미널(분할 안의 pane 포함)의 툴바에 쓸 이름. 빈 글자면 Tabby 원래 이름을 쓴다 */
    nameFor (terminal: any, top: BaseTabComponent): string {
        if (!this.cfg.enabled) {
            return ''
        }
        const profile = terminal.profile
        const rule = profile?.id ? this.cfg.profileNames.find(r => r.profileId === profile.id) : undefined
        const template = rule?.name || this.cfg.format
        if (!template) {
            return ''
        }
        const o = profile?.options ?? {}
        return this.format(template, {
            name: profile?.name ?? '',
            title: top.customTitle || top.title || '',
            group: this.runtime.groupOf(top)?.name ?? '',
            user: o.user ?? '',
            host: o.host ?? '',
            port: o.port !== undefined ? String(o.port) : '',
        })
    }

    private applyAll (): void {
        const alive = new Set<BaseTabComponent>()
        for (const top of this.app.tabs) {
            alive.add(top)
            this.watchTitle(top)
            const terminals: any[] = typeof (top as any).getAllTabs === 'function' ? (top as any).getAllTabs() : [top]
            for (const t of terminals) {
                this.apply(t, top)
            }
        }
        for (const [tab, sub] of [...this.titleSubs]) {
            if (!alive.has(tab)) {
                sub.unsubscribe()
                this.titleSubs.delete(tab)
            }
        }
    }

    /** 탭 이름이 바뀌면 {title}을 쓰는 툴바도 다시 그린다 */
    private watchTitle (tab: BaseTabComponent): void {
        if (!this.titleSubs.has(tab)) {
            this.titleSubs.set(tab, tab.titleChange$.subscribe(() => this.queue()))
        }
    }

    private apply (terminal: any, top: BaseTabComponent): void {
        const host: HTMLElement | undefined = terminal.element?.nativeElement
        const bar = host?.querySelector?.('terminal-toolbar')
        // 툴바 내용은 terminal-toolbar 안의 .content에 들어간다 (Tabby 1.0.234)
        const toolbar = bar?.querySelector(':scope > .content') ?? bar
        if (!toolbar) {
            return
        }
        const original = Array.from(toolbar.children).find(e => e.tagName === 'STRONG' && !e.classList.contains(OWN_CLASS)) as HTMLElement | undefined
        if (!original) {
            return
        }
        let own = toolbar.querySelector<HTMLElement>(`:scope > strong.${OWN_CLASS}`)
        const name = this.nameFor(terminal, top)
        if (!name) {
            own?.remove()
            original.classList.remove(HIDDEN_CLASS)
            return
        }
        if (!own) {
            own = document.createElement('strong')
            own.addEventListener('click', e => e.stopPropagation())
            toolbar.insertBefore(own, original)
        }
        const className = `${original.className.replace(HIDDEN_CLASS, '').trim()} ${OWN_CLASS}`.trim()
        if (own.className !== className) {
            own.className = className
        }
        if (own.textContent !== name) {
            own.textContent = name
        }
        const tip = `원래 이름: ${original.textContent?.trim() ?? ''}`
        if (own.title !== tip) {
            own.title = tip
        }
        original.classList.add(HIDDEN_CLASS)
    }
}
