import { Injectable, NgZone } from '@angular/core'
import { AppService, BaseTabComponent, ConfigService } from 'tabby-core'
import { ServerInfoConfig, ServerInfoItem } from '../models'
import { TabKitLogService } from './log.service'

/** 툴바 칩 하나에 보일 최대 글자 수 (전체 값은 툴팁) */
const CHIP_MAX = 40
/** 명령 하나의 출력에서 읽을 최대 바이트 */
const OUTPUT_MAX = 2000
/** 확인 주기 (설정한 갱신 주기와 별개로, 갱신할 때가 됐는지 살피는 간격) */
const TICK_MS = 1000

/** 예시 항목 (리눅스 기준) */
export const SERVER_INFO_EXAMPLES: ServerInfoItem[] = [
    { enabled: true, label: '부하', command: "cut -d' ' -f1-3 /proc/loadavg", profileId: '' },
    { enabled: true, label: '메모리', command: "free -m | awk '/^Mem:/{printf \"%d/%dM\", $3, $2}'", profileId: '' },
    { enabled: true, label: '디스크', command: "df -h / | awk 'NR==2{print $5}'", profileId: '' },
    { enabled: true, label: '가동', command: 'uptime -p', profileId: '' },
]

interface PaneState {
    lastRun: number
    running: boolean
    /** 항목 순서대로 결과. error면 명령 실패 */
    results: { label: string, value: string, error: boolean }[]
}

/**
 * 툴바 서버 정보: 사용자가 정한 명령을 SSH 서버에서 실행해 결과를 툴바에 작게 보여 준다.
 * - 터미널에는 아무것도 입력하지 않는다. 이미 연결된 SSH 연결에 별도 실행 채널(exec)을 열어 돌린다 (server-stats 플러그인과 같은 방식).
 * - 지금 보고 있는 탭(분할이면 그 안의 모든 SSH pane)만 정한 주기로 갱신한다. 안 보이는 탭에는 명령을 보내지 않는다.
 * - 결과가 길거나 여러 줄이면 한 줄로 합쳐 줄이고, 툴바 폭을 넘으면 잘라 흐리게 보인다. 전체 값은 마우스를 올리면 보인다.
 */
@Injectable({ providedIn: 'root' })
export class ServerInfoService {
    private installed = false
    private states = new WeakMap<any, PaneState>()

    constructor (
        private app: AppService,
        private config: ConfigService,
        private logger: TabKitLogService,
        private zone: NgZone,
    ) { }

    private get cfg (): ServerInfoConfig {
        return this.config.store.tabkit.toolbar.info
    }

    install (): void {
        if (this.installed) {
            return
        }
        this.installed = true
        this.zone.runOutsideAngular(() => setInterval(() => this.tick(), TICK_MS))
        this.app.activeTabChange$.subscribe(() => this.zone.runOutsideAngular(() => setTimeout(() => this.tick(), 300)))
        this.config.changed$.subscribe(() => this.zone.runOutsideAngular(() => setTimeout(() => this.refreshAll(true), 100)))
    }

    /** 실행 채널을 열 수 있는 SSH pane인지 */
    private sshClientOf (pane: any): any {
        const client = pane?.session?.ssh?.ssh
        return pane?.session?.open && typeof client?.openSessionChannel === 'function' ? client : null
    }

    itemsFor (pane: any): ServerInfoItem[] {
        const id = pane?.profile?.id
        return (this.cfg?.items ?? []).filter(i => i.enabled && i.command?.trim() && (!i.profileId || i.profileId === id))
    }

    private panesOf (tab: BaseTabComponent | null): any[] {
        if (!tab) {
            return []
        }
        return typeof (tab as any).getAllTabs === 'function' ? (tab as any).getAllTabs() : [tab]
    }

    private tick (): void {
        if (!this.cfg?.enabled) {
            return
        }
        const interval = Math.max(3, this.cfg.interval || 15) * 1000
        for (const pane of this.panesOf(this.app.activeTab)) {
            // 창·분할 크기가 바뀌어도 잘림 표시가 맞도록 매번 다시 잰다
            const box: HTMLElement | null = pane?.element?.nativeElement?.querySelector?.('terminal-toolbar .tk-info')
            box?.classList.toggle('tk-overflow', box.scrollWidth > box.clientWidth + 1)
            const st = this.states.get(pane)
            if (st?.running || (st && Date.now() - st.lastRun < interval)) {
                continue
            }
            this.refresh(pane)
        }
    }

    /** 설정이 바뀌면 화면을 다시 그리고(끄면 지운다), 보고 있는 탭은 바로 다시 조회한다 */
    private refreshAll (force: boolean): void {
        for (const tab of this.app.tabs) {
            for (const pane of this.panesOf(tab)) {
                if (!this.cfg?.enabled || !this.itemsFor(pane).length) {
                    this.render(pane, null)
                } else if (force && tab === this.app.activeTab) {
                    const st = this.states.get(pane)
                    if (st) {
                        st.lastRun = 0
                    }
                }
            }
        }
        this.tick()
    }

    async refresh (pane: any): Promise<void> {
        const client = this.sshClientOf(pane)
        const items = this.itemsFor(pane)
        if (!client || !items.length) {
            this.render(pane, null)
            return
        }
        const st: PaneState = this.states.get(pane) ?? { lastRun: 0, running: false, results: [] }
        this.states.set(pane, st)
        st.running = true
        st.lastRun = Date.now()
        const timeout = Math.max(1, this.cfg.timeout || 10)
        try {
            const out = await exec(client, buildScript(items, timeout), (timeout * items.length + 5) * 1000)
            st.results = parseOutput(out, items)
        } catch (e: any) {
            st.results = [{ label: '서버 정보', value: String(e?.message ?? e), error: true }]
            this.logger.log('server-info-failed', String(e?.message ?? e))
        } finally {
            st.running = false
            st.lastRun = Date.now()
        }
        this.render(pane, st)
    }

    /** 툴바 이름 뒤에 결과 칩을 그린다. state가 null이면 지운다 */
    render (pane: any, state: PaneState | null): void {
        const bar: HTMLElement | null = pane?.element?.nativeElement?.querySelector?.('terminal-toolbar')
        const content = (bar?.querySelector(':scope > .content') ?? bar) as HTMLElement | null
        if (!content) {
            return
        }
        let box = content.querySelector<HTMLElement>(':scope > .tk-info')
        if (!state || !state.results.length) {
            box?.remove()
            content.classList.remove('tk-has-info')
            return
        }
        if (!box) {
            box = document.createElement('span')
            box.className = 'tk-info'
        }
        // 이름(우리 것과 원래 것) 바로 뒤에 둔다
        const names = Array.from(content.children).filter(e => e.tagName === 'STRONG')
        const after = names[names.length - 1]
        if (after && after.nextElementSibling !== box) {
            after.after(box)
        }
        const key = JSON.stringify(state.results)
        if (box.dataset.key !== key) {
            box.dataset.key = key
            box.textContent = ''
            for (const r of state.results) {
                const chip = document.createElement('span')
                chip.className = 'tk-chip' + (r.error ? ' tk-err' : '')
                const b = document.createElement('b')
                b.textContent = r.label
                chip.append(b, document.createTextNode(' ' + shorten(r.value)))
                box.append(chip)
            }
            box.title = state.results.map(r => `${r.label}: ${r.value}`).join('\n') + `\n(갱신: ${new Date(state.lastRun).toLocaleTimeString()})`
        }
        content.classList.add('tk-has-info')
        // 폭을 넘으면 끝을 흐리게 해서 잘렸다는 것을 보인다
        box.classList.toggle('tk-overflow', box.scrollWidth > box.clientWidth + 1)
    }
}

/** 여러 줄은 " · "로 합치고 길면 줄인다 */
function shorten (value: string): string {
    const one = value.split(/\r?\n/).map(s => s.trim()).filter(Boolean).join(' · ')
    return one.length > CHIP_MAX ? one.slice(0, CHIP_MAX - 1) + '…' : one
}

/**
 * 항목마다 표시줄을 찍고 명령을 돌리는 셸 스크립트.
 * 명령은 heredoc으로 넘겨 따옴표를 건드리지 않고, 서버에 timeout이 있으면 항목마다 시간 제한을 건다.
 * 출력은 변수에 받아 종료 코드를 그대로 남긴다 (124 = 시간 초과).
 */
function buildScript (items: ServerInfoItem[], timeout: number): string {
    const parts = [
        'export LC_ALL=C PATH="/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin:$PATH"',
        `if command -v timeout >/dev/null 2>&1; then __tk_t="timeout ${timeout}"; else __tk_t=""; fi`,
    ]
    items.forEach((item, i) => {
        const eof = `__TK_EOF_${i}__`
        parts.push(
            `printf '\\n__TK_ITEM_${i}__\\n'`,
            `__tk_out=$($__tk_t /bin/sh 2>&1 <<'${eof}'`,
            item.command,
            eof,
            ')',
            '__tk_code=$?',
            `printf '%s' "$__tk_out" | head -c ${OUTPUT_MAX}`,
            `printf '\\n__TK_CODE_${i}__%s\\n' "$__tk_code"`,
        )
    })
    parts.push(`printf '\\n__TK_END__\\n'`)
    return parts.join('\n')
}

function parseOutput (out: string, items: ServerInfoItem[]): PaneState['results'] {
    return items.map((item, i) => {
        const start = out.indexOf(`__TK_ITEM_${i}__`)
        const end = out.indexOf(`__TK_CODE_${i}__`)
        if (start < 0 || end < 0) {
            return { label: item.label, value: '결과 없음', error: true }
        }
        const value = out.slice(start + `__TK_ITEM_${i}__`.length, end).trim()
        const code = parseInt(out.slice(end + `__TK_CODE_${i}__`.length), 10) || 0
        if (code === 124) {
            return { label: item.label, value: '시간 초과', error: true }
        }
        // 실패해도 출력이 있으면 보여 준다 (예: grep이 못 찾음). 출력이 없으면 종료 코드를 보인다
        return { label: item.label, value: value || (code ? `실패 (${code})` : '-'), error: code !== 0 }
    })
}

/** 연결된 SSH 클라이언트에 실행 채널을 열어 명령을 돌리고 표준 출력을 돌려준다 */
async function exec (client: any, script: string, timeoutMs: number): Promise<string> {
    // 어떤 셸·따옴표 규칙에서도 깨지지 않도록 스크립트를 8진수 이스케이프로 넘겨 /bin/sh가 풀어 실행하게 한다
    const bytes = new TextEncoder().encode(script)
    const escaped = Array.from(bytes, b => '\\0' + b.toString(8).padStart(3, '0')).join('')
    const command = `/bin/sh -c 'eval "$(printf %b "${escaped}")"'`
    const channel = await client.activateChannel(await client.openSessionChannel())
    return new Promise<string>((resolve, reject) => {
        let buffer = ''
        let done = false
        const decoder = new TextDecoder('utf-8')
        const subs: any[] = []
        const finish = (error?: Error) => {
            if (done) {
                return
            }
            done = true
            clearTimeout(timer)
            subs.forEach(s => s.unsubscribe?.())
            try {
                channel.close?.()
            } catch { }
            if (error && !buffer.includes('__TK_END__')) {
                reject(error)
            } else {
                resolve(buffer)
            }
        }
        const timer = setTimeout(() => finish(new Error('시간 초과')), timeoutMs)
        subs.push(channel.data$?.subscribe((d: Uint8Array) => {
            buffer += decoder.decode(d, { stream: true })
            if (buffer.includes('__TK_END__')) {
                finish()
            }
        }))
        subs.push(channel.closed$?.subscribe(() => setTimeout(() => finish(new Error('채널이 닫혔습니다')), 100)))
        const run = channel.requestExec ?? channel.exec
        if (typeof run !== 'function') {
            finish(new Error('이 SSH 연결은 명령 실행을 지원하지 않습니다'))
            return
        }
        Promise.resolve(run.call(channel, command)).catch((e: any) => finish(e instanceof Error ? e : new Error(String(e))))
    })
}
