import { Injectable, NgZone } from '@angular/core'
import { Subscription } from 'rxjs'
import { AppService, BaseTabComponent, ConfigService, NotificationsService, PlatformService, TabRecoveryService } from 'tabby-core'
import { ToolbarConfig } from '../models'
import { GroupRuntimeService } from './groupRuntime.service'
import { TabKitLogService } from './log.service'
import { I18nKey, t } from '../i18n'

/** 이름 형식에 쓸 수 있는 변수 */
export const TOOLBAR_VARIABLES: { key: string, label: I18nKey }[] = [
    { key: 'name', label: 'var.name' },
    { key: 'title', label: 'var.title' },
    { key: 'group', label: 'var.group' },
    { key: 'user', label: 'var.user' },
    { key: 'host', label: 'var.host' },
    { key: 'port', label: 'var.port' },
]

/** 기본 이름 형식 미리 정해 둔 것 (빈 글자 = Tabby 원래 이름) */
export const TOOLBAR_PRESETS: { value: string, label: I18nKey }[] = [
    { value: '', label: 'preset.original' },
    { value: '{name}', label: 'preset.name' },
    { value: '{title}', label: 'preset.title' },
    { value: '{name} ({user}@{host})', label: 'preset.nameUserHost' },
    { value: '{title} - {host}', label: 'preset.titleHost' },
]

/** 우클릭 → 복사 형식 미리 정해 둔 것 */
export const COPY_PRESETS: { value: string, label: I18nKey }[] = [
    { value: '{host}', label: 'copy.host' },
    { value: '{user}@{host}', label: 'copy.userHost' },
    { value: '{host}:{port}', label: 'copy.hostPort' },
    { value: '{user}@{host}:{port}', label: 'copy.userHostPort' },
    { value: 'ssh {user}@{host} -p {port}', label: 'copy.sshCommand' },
]

/**
 * 우클릭 → 이름 바꾸기로 정한 이름. 터미널(pane) 객체의 속성이자 복원 토큰의 필드 이름이다.
 * 토큰에 들어가므로 Tabby 내장 복원·마지막 세션·그룹 저장에 함께 저장되고, 저장되지 않으면 그 탭에서만 쓰인다
 */
export const MANUAL_NAME_KEY = 'tkToolbarName'

/** 우리가 넣은 이름 요소와 숨긴 원래 요소를 구분하는 class */
const OWN_CLASS = 'tk-toolbar-name'
const HIDDEN_CLASS = 'tk-toolbar-orig'
const INPUT_CLASS = 'tk-toolbar-input'

interface EditState {
    terminal: any
    input: HTMLInputElement
    hidden: HTMLElement
    done: boolean
}

/**
 * 터미널 툴바 이름 바꾸기.
 * SSH·Telnet·Serial 탭 위쪽 툴바에는 연결 정보(root@10.0.0.1:22 등)가 이름으로 표시된다.
 * Tabby 템플릿은 바꿀 수 없으므로 원래 이름 요소(<strong>)를 숨기고 그 앞에 우리 요소를 넣는다.
 * Angular가 원래 요소를 계속 갱신해도 우리 요소는 건드리지 않는다. 기능을 끄면 원래대로 돌린다.
 * 이름 우선순위: 우클릭으로 정한 이름 > 프로필별 이름 > 기본 이름 형식 > Tabby 원래 이름.
 * DOM만 다루므로 Angular 영역 밖에서 돈다.
 */
@Injectable({ providedIn: 'root' })
export class ToolbarNameService {
    private installed = false
    private queued = false
    private titleSubs = new Map<BaseTabComponent, Subscription>()
    /** 툴바(.content) → 그 툴바의 터미널과 최상위 탭. 우클릭 때 찾는다 */
    private owners = new WeakMap<Element, { terminal: any, top: BaseTabComponent }>()
    private editing: EditState | null = null

    constructor (
        private app: AppService,
        private config: ConfigService,
        private runtime: GroupRuntimeService,
        private tabRecovery: TabRecoveryService,
        private platform: PlatformService,
        private notifications: NotificationsService,
        private logger: TabKitLogService,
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
        this.patchRecovery()
        this.app.tabsChanged$.subscribe(() => this.queue())
        this.app.tabOpened$.subscribe(() => this.queue())
        this.app.activeTabChange$.subscribe(() => this.queue())
        this.config.changed$.subscribe(() => this.queue())
        this.runtime.changed$.subscribe(() => this.queue())
        this.queue()
    }

    /**
     * 우클릭으로 정한 이름을 복원 토큰에 싣고, 복원할 때 다시 탭에 넣는다.
     * 분할 탭도 안쪽 pane마다 같은 서비스 함수를 거치므로 pane별로 저장된다.
     * 탭을 만들 때 inputs가 그대로 탭 객체 속성이 된다 (TabsService.create)
     */
    private patchRecovery (): void {
        const rec: any = this.tabRecovery
        const getFull = rec.getFullRecoveryToken.bind(rec)
        rec.getFullRecoveryToken = async (tab: any, options?: any) => {
            const token = await getFull(tab, options)
            const manual = tab?.[MANUAL_NAME_KEY]
            if (token && typeof manual === 'string' && manual) {
                token[MANUAL_NAME_KEY] = manual
            }
            return token
        }
        const recover = rec.recoverTab.bind(rec)
        rec.recoverTab = async (token: any) => {
            const params = await recover(token)
            const manual = token?.[MANUAL_NAME_KEY]
            if (params && typeof manual === 'string' && manual) {
                params.inputs = { ...params.inputs, [MANUAL_NAME_KEY]: manual }
            }
            return params
        }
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
    nameFor (terminal: any, top: BaseTabComponent, withManual = true): string {
        if (!this.cfg.enabled) {
            return ''
        }
        const profile = terminal.profile
        const manual = withManual ? terminal[MANUAL_NAME_KEY] : undefined
        const rule = profile?.id ? this.cfg.profileNames.find(r => r.profileId === profile.id) : undefined
        const template = manual || rule?.name || this.cfg.format
        if (!template) {
            return ''
        }
        return this.format(template, this.varsFor(terminal, top))
    }

    /** 형식에 채울 값: 프로필 연결 정보와 탭·그룹 이름 */
    varsFor (terminal: any, top: BaseTabComponent): Record<string, string> {
        const profile = terminal.profile
        const o = profile?.options ?? {}
        return {
            name: profile?.name ?? '',
            title: top.customTitle || top.title || '',
            group: this.runtime.groupOf(top)?.name ?? '',
            user: o.user ?? '',
            host: o.host ?? '',
            port: o.port !== undefined ? String(o.port) : '',
        }
    }

    /** 우클릭 → 복사로 복사할 글자 (프로필별 형식 > 기본 형식) */
    copyTextFor (terminal: any, top: BaseTabComponent): string {
        const profile = terminal.profile
        const rule = profile?.id ? (this.cfg.copyProfileFormats ?? []).find(r => r.profileId === profile.id) : undefined
        const template = rule?.name || this.cfg.copyFormat || '{host}'
        return this.format(template, this.varsFor(terminal, top))
    }

    copy (terminal: any, top: BaseTabComponent): void {
        const text = this.copyTextFor(terminal, top)
        if (!text) {
            return
        }
        this.platform.setClipboard({ text })
        this.logger.log('toolbar-copied', text)
        this.zone.run(() => this.notifications.info(t('toolbar.copied', { text })))
    }

    /** 우클릭으로 정한 이름을 바꾼다. 빈 글자면 지운다(자동 이름으로 돌아감) */
    setManualName (terminal: any, top: BaseTabComponent | null, name: string): void {
        const value = name.trim()
        const before = terminal[MANUAL_NAME_KEY] ?? ''
        if (value) {
            terminal[MANUAL_NAME_KEY] = value
        } else {
            delete terminal[MANUAL_NAME_KEY]
        }
        if (before !== value) {
            this.logger.log('toolbar-renamed', { from: before, to: value })
            // Tabby 내장 복원 목록도 새 이름으로 저장되게 알린다
            this.zone.run(() => (top as any)?.emitRecoveryStateChangedHint?.())
        }
        this.queue()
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

    /** 툴바 이름이 들어가는 요소 (terminal-toolbar 안의 .content, Tabby 1.0.234) */
    private toolbarOf (terminal: any): HTMLElement | null {
        const host: HTMLElement | undefined = terminal.element?.nativeElement
        const bar = host?.querySelector?.('terminal-toolbar')
        return (bar?.querySelector(':scope > .content') ?? bar ?? null) as HTMLElement | null
    }

    private originalOf (toolbar: HTMLElement): HTMLElement | undefined {
        return Array.from(toolbar.children).find(e => e.tagName === 'STRONG' && !e.classList.contains(OWN_CLASS)) as HTMLElement | undefined
    }

    private apply (terminal: any, top: BaseTabComponent): void {
        const toolbar = this.toolbarOf(terminal)
        if (!toolbar) {
            return
        }
        this.owners.set(toolbar, { terminal, top })
        this.listenMenu(toolbar)
        if (this.editing?.terminal === terminal) {
            return
        }
        const original = this.originalOf(toolbar)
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
        const tip = t('toolbar.originalName', { name: original.textContent?.trim() ?? '' })
        if (own.title !== tip) {
            own.title = tip
        }
        original.classList.add(HIDDEN_CLASS)
    }

    /** 툴바 이름을 우클릭하면 이름 바꾸기 메뉴를 띄운다 (툴바마다 한 번만 건다) */
    private listenMenu (toolbar: HTMLElement): void {
        if ((toolbar as any).__tkMenu) {
            return
        }
        (toolbar as any).__tkMenu = true
        toolbar.addEventListener('contextmenu', (e: MouseEvent) => {
            const strong = (e.target as Element | null)?.closest?.('strong')
            const owner = this.owners.get(toolbar)
            if (!strong || strong.parentElement !== toolbar || !owner) {
                return
            }
            e.preventDefault()
            e.stopPropagation()
            this.showMenu(owner.terminal, owner.top, e)
        })
    }

    showMenu (terminal: any, top: BaseTabComponent, event?: MouseEvent): void {
        const manual = !!terminal[MANUAL_NAME_KEY]
        const items: any[] = []
        if (this.cfg.enabled) {
            items.push(
                { label: t('toolbar.rename'), click: () => this.zone.runOutsideAngular(() => setTimeout(() => this.startEdit(terminal, top))) },
                { label: t('toolbar.resetName'), enabled: manual, click: () => this.setManualName(terminal, top, '') },
            )
        }
        const copyText = this.copyTextFor(terminal, top)
        if (copyText) {
            if (items.length) {
                items.push({ type: 'separator' })
            }
            items.push({ label: t('toolbar.copy', { text: copyText.length > 60 ? copyText.slice(0, 57) + '…' : copyText }), click: () => this.copy(terminal, top) })
        }
        if (items.length) {
            this.platform.popupContextMenu(items, event)
        }
    }

    /** 보이는 이름 자리를 입력칸으로 바꾼다. Enter·포커스 이동 = 적용, Esc = 취소 */
    startEdit (terminal: any, top: BaseTabComponent): void {
        this.finishEdit(false)
        const toolbar = this.toolbarOf(terminal)
        const original = toolbar ? this.originalOf(toolbar) : undefined
        if (!toolbar || !original) {
            return
        }
        const own = toolbar.querySelector<HTMLElement>(`:scope > strong.${OWN_CLASS}`)
        const shown = own ?? original
        const input = document.createElement('input')
        input.className = INPUT_CLASS
        input.spellcheck = false
        input.value = terminal[MANUAL_NAME_KEY] ?? shown.textContent?.trim() ?? ''
        input.placeholder = t('toolbar.emptyForAuto')
        input.title = t('toolbar.editHint', { name: original.textContent?.trim() ?? '' })
        const state: EditState = { terminal, input, hidden: shown, done: false }
        this.editing = state
        toolbar.insertBefore(input, shown)
        shown.style.display = 'none'
        // 편집 중에는 마우스가 벗어나도 툴바가 숨지 않게 한다
        terminal.hideToolbar = () => null
        this.zone.run(() => terminal.showToolbar?.())
        for (const type of ['mousedown', 'click', 'dblclick', 'contextmenu', 'keyup', 'keypress']) {
            input.addEventListener(type, e => e.stopPropagation())
        }
        input.addEventListener('keydown', e => {
            e.stopPropagation()
            if (e.key === 'Enter') {
                e.preventDefault()
                this.finishEdit(true, top)
            } else if (e.key === 'Escape') {
                e.preventDefault()
                this.finishEdit(false)
            }
        })
        input.addEventListener('blur', () => this.finishEdit(true, top))
        input.focus()
        input.select()
    }

    finishEdit (commit: boolean, top: BaseTabComponent | null = null): void {
        const state = this.editing
        if (!state || state.done) {
            return
        }
        state.done = true
        this.editing = null
        const { terminal, input, hidden } = state
        const value = input.value.trim()
        input.remove()
        hidden.style.display = ''
        delete terminal.hideToolbar
        this.zone.run(() => terminal.hideToolbar?.())
        if (commit) {
            const auto = this.nameFor(terminal, top ?? terminal, false) || this.originalText(terminal)
            // 자동으로 붙는 이름을 그대로 두고 Enter를 누른 경우는 수동 이름으로 고정하지 않는다
            if (!terminal[MANUAL_NAME_KEY] && value === auto) {
                this.queue()
            } else {
                this.setManualName(terminal, top, value)
            }
        } else {
            this.queue()
        }
        terminal.frontend?.focus?.()
    }

    private originalText (terminal: any): string {
        const toolbar = this.toolbarOf(terminal)
        return (toolbar && this.originalOf(toolbar)?.textContent?.trim()) ?? ''
    }
}
