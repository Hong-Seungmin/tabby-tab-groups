export const GROUP_COLORS = ['#e5484d', '#f76b15', '#ffc53d', '#46a758', '#12a594', '#0090ff', '#8e4ec6', '#d6409f']
export const GROUP_COLOR_NAMES = ['빨강', '주황', '노랑', '초록', '청록', '파랑', '보라', '분홍']

/**
 * 바로 열어도 되는 탭 종류. 이 밖의 탭(SSH·Telnet·Serial, RDP 같은 다른 플러그인 탭 등)은
 * 연결·인증 창이 뜰 수 있으므로 대기 탭으로 열고 활성화될 때 연결한다 (기획서 §4.1).
 */
const DIRECT_TYPES = ['app:local-tab']

export function uid (): string {
    return Math.random().toString(36).slice(2, 10) + Date.now().toString(36)
}

/** 토큰에서 비밀 필드를 제거한다 (비밀번호는 Tabby 저장소에만 맡긴다) */
export function stripSecrets (obj: any): any {
    if (Array.isArray(obj)) {
        return obj.map(stripSecrets)
    }
    if (obj && typeof obj === 'object') {
        const out: any = {}
        for (const [k, v] of Object.entries(obj)) {
            if (/^(password|passphrase|privateKeyPassphrase)$/i.test(k)) {
                continue
            }
            out[k] = stripSecrets(v)
        }
        return out
    }
    return obj
}

/** 토큰(분할 탭이면 하위 pane 포함)에 활성화할 때 연결해야 하는 탭이 있는지 */
export function needsStandby (token: any): boolean {
    if (!token) {
        return false
    }
    if (token.type === 'app:split-tab') {
        return (token.children ?? []).some(needsStandby)
    }
    if (DIRECT_TYPES.includes(token.type)) {
        // 관리자 권한 로컬 셸은 시작할 때 Windows UAC 창이 뜬다
        return !!token.profile?.options?.runAsAdministrator
    }
    return true
}

/**
 * 프로필로 저장된 그룹용 토큰을 만든다 (Tabby 관례: 프로필 type "ssh" → 탭 토큰 "app:ssh-tab").
 * ProfilesService.newTabParametersForProfile처럼 안쪽 탭에 프로필 이름·색·아이콘을 넣는다.
 */
export function tokenForProfile (profile: any): any {
    const inner: any = { type: `app:${profile.type}-tab`, profile, tabTitle: profile.name ?? '' }
    if (profile.color) {
        inner.tabColor = profile.color
    }
    if (profile.icon) {
        inner.tabIcon = profile.icon
    }
    if (profile.disableDynamicTitle) {
        inner.disableDynamicTitle = true
    }
    return {
        type: 'app:split-tab',
        ratios: [1],
        orientation: 'h',
        tabTitle: profile.name ?? '',
        ...profile.color ? { tabColor: profile.color } : {},
        children: [inner],
    }
}

/**
 * 같은 원소 집합에서 한 원소만 이동했을 때, 그 이동으로 설명되는 후보를 모두 찾는다.
 * 이웃한 두 탭이 자리를 바꾼 경우("X가 왼쪽으로"와 "A가 오른쪽으로"가 같은 결과)처럼 후보가 여럿일 수 있다.
 */
export function findMovedCandidates<T> (before: T[], after: T[]): T[] {
    if (before.length !== after.length || before.length < 2) {
        return []
    }
    if (!before.every(x => after.includes(x))) {
        return []
    }
    if (before.every((x, i) => after[i] === x)) {
        return []
    }
    return before.filter(candidate => {
        const b = before.filter(x => x !== candidate)
        const a = after.filter(x => x !== candidate)
        return b.every((x, i) => a[i] === x)
    })
}

/**
 * Tabby가 잘못 띄운 인스턴스인지.
 * node-pty는 Windows에서 로컬 셸(ConPTY)을 닫을 때 콘솔 프로세스 목록을 얻으려고
 * process.execPath로 conpty_console_list_agent를 fork한다. Tabby에서는 execPath가 Tabby.exe라
 * 보조 스크립트 대신 Tabby 전체가 하나 더 떠서 빈 창이 잠깐 보였다 사라진다.
 * 그 인스턴스의 명령줄에는 conpty_console_list_agent 경로가 들어 있다.
 */
export function isConptyAgentInstance (): boolean {
    try {
        // eslint-disable-next-line @typescript-eslint/no-var-requires
        const argv: string[] = require('@electron/remote').process.argv ?? []
        return argv.some(a => typeof a === 'string' && a.includes('conpty_console_list_agent'))
    } catch {
        return false
    }
}

/** 이 Tabby 프로세스를 저장 없이 바로 끝낸다 */
export function exitThisInstance (): void {
    try {
        // eslint-disable-next-line @typescript-eslint/no-var-requires
        require('@electron/remote').app.exit(0)
    } catch {
        window.close()
    }
}
