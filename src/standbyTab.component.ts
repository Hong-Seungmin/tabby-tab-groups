import { Component, Injector } from '@angular/core'
import { AppService, BaseTabComponent, TabRecoveryService, TabsService } from 'tabby-core'

/**
 * 지연 탭: 저장된 이름/색만 보여 주고, 처음 활성화될 때 실제 탭으로 바뀐다.
 * 연결과 인증은 실제 탭이 만들어진 뒤에 시작되므로 인증 창이 항상 그 탭 위에서 뜬다.
 */
@Component({
    selector: 'tab-groups-standby-tab',
    template: `
        <div class="tg-standby">
            <div class="tg-standby-title">{{ customTitle || title }}</div>
            <div class="tg-standby-desc">대기 탭입니다. 이 탭을 활성화하면 연결합니다.</div>
            <button class="btn btn-primary" (click)="materialize('button')">지금 연결</button>
        </div>
    `,
    styles: [`
        .tg-standby { display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100%; gap: 10px; opacity: .8 }
        .tg-standby-title { font-size: 18px; font-weight: bold }
    `],
})
export class StandbyTabComponent extends BaseTabComponent {
    /** 저장된 복원 토큰 (Tabby 내장 형식) */
    innerToken: any
    /** 그룹 열기가 끝나기 전에는 포커스를 받아도 실제 탭으로 바꾸지 않는다 */
    armed = false
    private materializing = false

    constructor (private inj: Injector) {
        super(inj)
    }

    ngOnInit (): void {
        if (this.innerToken?.tabTitle) {
            this.setTitle(this.innerToken.tabTitle)
        }
        this.focused$.subscribe(() => {
            if (this.armed) {
                this.materialize('focused')
            }
        })
    }

    /** 내장 복원/그룹 저장에는 원래 탭의 토큰을 그대로 돌려준다 */
    async getRecoveryToken (): Promise<any> {
        return { ...this.innerToken }
    }

    async materialize (reason: string): Promise<void> {
        if (this.materializing) {
            return
        }
        this.materializing = true
        const injector = this.inj
        const app = injector.get(AppService)
        const tabRecovery = injector.get(TabRecoveryService)
        const tabsService = injector.get(TabsService)
        // 순환 의존을 피하려고 런타임에 가져온다
        const tabGroups = (window as any).__tabGroups
        tabGroups?.log('standby-activate', { title: this.customTitle || this.title, reason })

        const token = await tabRecovery.getFullRecoveryToken(this, { includeState: false })
        const params = token ? await tabRecovery.recoverTab(token) : null
        if (!params) {
            this.materializing = false
            tabGroups?.log('standby-activate-failed', token?.type)
            return
        }
        let tab: BaseTabComponent = tabsService.create(params)
        tab = tabGroups ? tabGroups.wrapIfNeeded(tab) : tab
        tabGroups?.transferMembership(this, tab)
        const index = app.tabs.indexOf(this)
        app.addTabRaw(tab, index + 1)
        this.destroy()
    }
}
