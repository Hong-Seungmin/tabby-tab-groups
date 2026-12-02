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

/** 같은 원소 집합에서 한 원소만 이동했을 때 그 원소를 찾는다 */
export function findMovedItem<T> (before: T[], after: T[]): T | null {
    if (before.length !== after.length || before.length < 2) {
        return null
    }
    if (!before.every(x => after.includes(x))) {
        return null
    }
    if (before.every((x, i) => after[i] === x)) {
        return null
    }
    for (const candidate of before) {
        const b = before.filter(x => x !== candidate)
        const a = after.filter(x => x !== candidate)
        if (b.every((x, i) => a[i] === x)) {
            return candidate
        }
    }
    return null
}
