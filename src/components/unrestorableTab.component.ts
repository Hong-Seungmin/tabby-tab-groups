import { Component, Injector } from '@angular/core'
import { BaseTabComponent } from 'tabby-core'
import { I18nKey, t } from '../i18n'

/**
 * 복원 불가 탭 (F9).
 * 프로필이 지워졌거나 그 탭을 만드는 플러그인이 없어서 복원하지 못한 탭의 자리표시.
 * 토큰은 버리지 않고 그대로 들고 있어, 플러그인을 다시 설치하면 [다시 시도]로 복원할 수 있다.
 * 이 탭을 닫으면 (종료 시 그룹 저장이 켜져 있을 때) 저장된 그룹에서도 빠진다.
 */
@Component({
    selector: 'tabkit-unrestorable-tab',
    template: `
        <div class="tg-unrestorable">
            <div class="tg-title">{{ customTitle || title }}</div>
            <div class="tg-reason">{{ t('unrestorable.reason') }}</div>
            <div class="tg-detail text-muted">{{ t('unrestorable.kind') }} <code>{{ innerToken?.type }}</code>{{ profileName ? ' · ' + profileLabel() : '' }}</div>
            <div class="tg-detail text-muted">{{ t('unrestorable.hint') }}</div>
            <div class="d-flex gap-2 mt-2">
                <button class="btn btn-primary" (click)="retry()">{{ t('unrestorable.retry') }}</button>
                <button class="btn btn-secondary" (click)="destroy()">{{ t('unrestorable.close') }}</button>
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
    t = (key: I18nKey): string => t(key)

    profileLabel (): string {
        return t('unrestorable.profile', { name: (this as any).profileName })
    }

    innerToken: any

    constructor (private inj: Injector) {
        super(inj)
    }

    get profileName (): string | null {
        const find = (t: any): string | null => t?.profile?.name ?? (t?.children ?? []).map(find).find(Boolean) ?? null
        return find(this.innerToken)
    }

    ngOnInit (): void {
        this.setTitle(this.innerToken?.tabCustomTitle || this.innerToken?.tabTitle || t('unrestorable.title'))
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
