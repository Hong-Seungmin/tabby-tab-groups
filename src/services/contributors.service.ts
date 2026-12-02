import { Inject, Injectable, Optional } from '@angular/core'
import { BaseTabComponent } from 'tabby-core'
import { TabStateContributor } from '../api'
import { TabGroupsLogService } from './log.service'

export const CONTRIB_KEY = 'x-tab-groups'

/** 다른 플러그인의 탭별 상태 저장·복원 (F7 어댑터 단계) */
@Injectable({ providedIn: 'root' })
export class ContributorsService {
    constructor (
        @Optional() @Inject(TabStateContributor) private contributors: TabStateContributor[] | null,
        private logger: TabGroupsLogService,
    ) { }

    get count (): number {
        return this.contributors?.length ?? 0
    }

    /** 토큰에 기여 데이터를 덧붙인다. 이전 데이터(지금 없는 플러그인 것 포함)는 유지한다 */
    async attach (tab: BaseTabComponent, token: any): Promise<void> {
        if (!this.contributors?.length) {
            return
        }
        const contrib = { ...token[CONTRIB_KEY]?.contrib }
        for (const c of this.contributors) {
            try {
                const data = await c.capture(tab)
                if (data !== null && data !== undefined) {
                    contrib[c.id] = data
                }
            } catch (e) {
                this.logger.log('contributor-capture-failed', { id: c.id, error: String(e) })
            }
        }
        token[CONTRIB_KEY] = { ...token[CONTRIB_KEY], contrib }
    }

    async apply (tab: BaseTabComponent, token: any): Promise<void> {
        const contrib = token?.[CONTRIB_KEY]?.contrib
        if (!contrib || !this.contributors?.length) {
            return
        }
        for (const c of this.contributors) {
            if (c.id in contrib) {
                try {
                    await c.restore(tab, contrib[c.id])
                } catch (e) {
                    this.logger.log('contributor-restore-failed', { id: c.id, error: String(e) })
                }
            }
        }
    }
}
