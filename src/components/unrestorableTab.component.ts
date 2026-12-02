import { Component, Injector } from '@angular/core'
import { BaseTabComponent } from 'tabby-core'

/**
 * 복원 불가 탭 (F9).
 * 프로필이 지워졌거나 그 탭을 만드는 플러그인이 없어서 복원하지 못한 탭의 자리표시.
 * 토큰은 버리지 않고 그대로 들고 있어, 플러그인을 다시 설치하면 [다시 시도]로 복원할 수 있다.
 * 이 탭을 닫으면 (종료 시 그룹 저장이 켜져 있을 때) 저장된 그룹에서도 빠진다.
 */
@Component({
    selector: 'tab-groups-unrestorable-tab',
    template: `
        <div class="tg-unrestorable">
            <div class="tg-title">{{ customTitle || title }}</div>
            <div class="tg-reason">이 탭을 복원하지 못했습니다.</div>
            <div class="tg-detail text-muted">종류: <code>{{ innerToken?.type }}</code>{{ profileName ? ' · 프로필: ' + profileName : '' }}</div>
            <div class="tg-detail text-muted">프로필이 삭제되었거나 이 탭을 만드는 플러그인이 설치되어 있지 않을 수 있습니다.</div>
            <div class="d-flex gap-2 mt-2">
                <button class="btn btn-primary" (click)="retry()">다시 시도</button>
                <button class="btn btn-secondary" (click)="destroy()">닫기 (그룹에서 제거)</button>
            </div>
        </div>
    `,
    styles: [`
        .tg-unrestorable { display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100%; gap: 6px }
        .tg-title { font-size: 18px; font-weight: bold }
        .tg-reason { color: var(--bs-warning, #e5a50a) }
    `],
})
export class UnrestorableTabComponent extends BaseTabComponent {
    innerToken: any

    constructor (private inj: Injector) {
        super(inj)
    }

    get profileName (): string | null {
        const find = (t: any): string | null => t?.profile?.name ?? (t?.children ?? []).map(find).find(Boolean) ?? null
        return find(this.innerToken)
    }

    ngOnInit (): void {
        this.setTitle(this.innerToken?.tabCustomTitle || this.innerToken?.tabTitle || '복원 불가')
    }

    /** 원래 토큰을 그대로 저장한다 (마지막 세션·그룹에서 사라지지 않도록) */
    async getRecoveryToken (): Promise<any> {
        return { ...this.innerToken }
    }

    retry (): void {
        // eslint-disable-next-line @typescript-eslint/no-var-requires
        const { GroupOpenerService } = require('../services/groupOpener.service')
        this.inj.get(GroupOpenerService).retryUnrestorable(this)
    }
}
