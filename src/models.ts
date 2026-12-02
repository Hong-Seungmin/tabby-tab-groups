export type ConnectMode = 'on-activate' | 'immediate'
export type OpenMode = 'append' | 'replace'
export type SaveScope = 'all' | 'current-tab' | 'current-group'
export type StartupAction = 'restore' | 'open-groups' | 'ask' | 'none'

/** 저장된 그룹에 들어 있는 탭 1개 */
export interface GroupTab {
    /** Tabby 내장 복원 토큰 (getFullRecoveryToken 결과, 분할 탭이면 app:split-tab 트리) */
    token: any
    connect: ConnectMode
}

/** 저장된 그룹 (이름 붙은 탭 묶음). 목록 순서가 단축키 1~9 슬롯 순서다 */
export interface SavedGroup {
    id: string
    name: string
    color: string
    tabs: GroupTab[]
    activeIndex: number
    /** 열기 방식. 없으면 append */
    openMode?: OpenMode
    favorite?: boolean
    createdAt?: string
    updatedAt: string
    lastUsedAt?: string
}

/** 열린 그룹 (탭바에 표시 중인 그룹) */
export interface OpenGroup {
    instanceId: string
    savedGroupId: string | null
    name: string
    color: string
    /** 접힌 그룹: 첫 탭(이름표)만 보이고 나머지 탭은 숨긴다 */
    collapsed?: boolean
}

/** 마지막 세션 스냅샷 */
export interface LastSession {
    savedAt: string
    reason: string
    tabs: { token: any, group: string | null }[]
    groups: OpenGroup[]
    activeIndex: number
}

/** 터미널 툴바 이름 규칙 (프로필별) */
export interface ToolbarProfileName {
    profileId: string
    name: string
}

/** 터미널 툴바 설정 */
export interface ToolbarConfig {
    /** 툴바 이름 바꾸기 사용 */
    enabled: boolean
    /** 기본 이름 형식. 빈 글자면 Tabby 원래 이름 (예: root@10.0.0.1:22) */
    format: string
    /** 프로필별 이름 형식 (기본 형식보다 우선) */
    profileNames: ToolbarProfileName[]
}

export interface TabKitConfig {
    saved: SavedGroup[]
    /** 종료할 때 열린 그룹의 상태를 저장된 그룹에 반영 */
    saveGroupsOnExit: boolean
    /** 시작할 때 할 일 (F1) */
    startupAction: StartupAction
    /** startupAction = open-groups일 때 열 저장된 그룹 id */
    startupGroups: string[]
    /** 그룹을 열 때 연결이 필요한 탭은 활성화될 때 연결 (대기 탭) */
    connectOnActivate: boolean
    /** 그룹 첫 탭을 끌면 그룹 전체가 이동 */
    dragGroupByHead: boolean
    /** Tabby(node-pty)가 로컬 셸을 닫을 때 잘못 띄우는 빈 Tabby 창을 바로 닫는다 */
    closeStrayInstance: boolean
    /** 터미널 툴바 */
    toolbar: ToolbarConfig
}
