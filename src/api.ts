import { BaseTabComponent } from 'tabby-core'

/**
 * 다른 플러그인이 탭마다 가진 상태를 Tab Groups 저장 내용에 함께 넣기 위한 확장 지점 (기획서 §5.3, F7).
 *
 * Tabby의 탭 복원 토큰에 들어가지 않는 상태(예: TerminalDecorator가 탭에 붙여 메모리에만 두는 값)를
 * 가진 플러그인이 구현한다. 자체 탭 종류(TabRecoveryProvider)나 프로필에 설정을 두는 플러그인은
 * 이미 저장되므로 구현할 필요가 없다.
 *
 * ```ts
 * import { TabStateContributor } from 'tabby-tab-groups'
 * @Injectable() class MyContributor extends TabStateContributor {
 *     id = 'my-plugin'
 *     async capture (tab) { return { enabled: tab['myState'] } }
 *     async restore (tab, data) { tab['myState'] = data.enabled }
 * }
 * // NgModule providers: { provide: TabStateContributor, useClass: MyContributor, multi: true }
 * ```
 * 저장 위치: 복원 토큰의 `x-tab-groups.contrib[id]`. 해당 플러그인이 없으면 데이터는 지우지 않고 그대로 둔다.
 */
export abstract class TabStateContributor {
    /** 플러그인 식별자 (저장 키) */
    abstract id: string
    /** 최상위 탭(대개 SplitTabComponent)의 상태를 JSON으로 저장할 수 있는 값으로 돌려준다. 없으면 null */
    abstract capture (tab: BaseTabComponent): Promise<any | null>
    /** 복원된 최상위 탭에 상태를 되돌린다 */
    abstract restore (tab: BaseTabComponent, data: any): Promise<void>
}
