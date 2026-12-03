import { Component, Injector } from '@angular/core'
import { BaseTabComponent } from 'tabby-core'
import { I18nKey, t } from '../i18n'

/**
 * 대기 탭: 저장된 이름·색만 보여 주고 연결하지 않는다.
 * 처음 활성화될 때 GroupOpenerService가 같은 위치의 실제 탭으로 바꾼다.
 */
@Component({
    selector: 'tabkit-standby-tab',
    template: `
        <div class="tg-standby">
            <div class="tg-standby-title">{{ customTitle || title }}</div>
            <div class="tg-standby-desc">{{ t('standby.desc') }}</div>
            <button class="btn btn-primary" (click)="activate('button')">{{ t('standby.connectNow') }}</button>
        </div>
    `,
    styles: [`
        .tg-standby { display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100%; gap: 10px; opacity: .8 }
        .tg-standby-title { font-size: 18px; font-weight: bold }
    `],
})
export class StandbyTabComponent extends BaseTabComponent {
    t = (key: I18nKey): string => t(key)
    /** 저장된 복원 토큰 (Tabby 내장 형식) */
    innerToken: any
    /** 그룹 열기가 끝나기 전에는 포커스를 받아도 실제 탭으로 바꾸지 않는다 */
    armed = false
    activating = false

    constructor (private inj: Injector) {
        super(inj)
    }

    ngOnInit (): void {
        if (this.innerToken?.tabTitle) {
            this.setTitle(this.innerToken.tabTitle)
        }
        this.focused$.subscribe(() => {
            if (this.armed) {
                this.activate('focused')
            }
        })
    }

    /** 내장 복원·그룹 저장에는 원래 탭의 토큰을 그대로 돌려준다 */
    async getRecoveryToken (): Promise<any> {
        return { ...this.innerToken }
    }

    activate (reason: string): void {
        // 순환 import를 피하려고 실행 시점에 가져온다
        // eslint-disable-next-line @typescript-eslint/no-var-requires
        const { GroupOpenerService } = require('../services/groupOpener.service')
        this.inj.get(GroupOpenerService).activateStandby(this, reason)
    }
}
