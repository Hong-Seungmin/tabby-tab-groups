export type ConnectMode = 'on-activate' | 'immediate'

/** 저장된 그룹에 들어 있는 탭 1개 */
export interface GroupTab {
    /** Tabby 내장 복원 토큰 (getFullRecoveryToken 결과, 분할 탭이면 app:split-tab 트리) */
    token: any
    connect: ConnectMode
}

/** 저장된 그룹 (이름 붙은 탭 묶음) */
export interface SavedGroup {
    id: string
    name: string
    color: string
    tabs: GroupTab[]
    activeIndex: number
    updatedAt: string
}

/** 열린 그룹 (탭바에 표시 중인 그룹) */
export interface OpenGroup {
    instanceId: string
    savedGroupId: string | null
    name: string
    color: string
}

/** 마지막 세션 스냅샷 */
export interface LastSession {
    savedAt: string
    reason: string
    tabs: { token: any, group: string | null }[]
    groups: OpenGroup[]
    activeIndex: number
}

export interface TabGroupsConfig {
    saved: SavedGroup[]
    /** 종료할 때 열린 그룹의 상태를 저장된 그룹에 반영 */
    saveGroupsOnExit: boolean
    /** 시작할 때 마지막 세션 복원 */
    restoreLastSession: boolean
    /** 그룹을 열 때 연결이 필요한 탭은 활성화될 때 연결 (대기 탭) */
    connectOnActivate: boolean
    /** 그룹 첫 탭을 끌면 그룹 전체가 이동 */
    dragGroupByHead: boolean
    /** 마지막 세션에 스크롤백 포함 */
    keepScrollback: boolean
}
