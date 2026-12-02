import { Injectable } from '@angular/core'

/** 디버그 로그. 테스트 도구가 `window.__tabGroups.debugLog`로 읽는다 */
@Injectable({ providedIn: 'root' })
export class TabGroupsLogService {
    entries: { t: number, event: string, detail?: any }[] = []

    log (event: string, detail?: any): void {
        this.entries.push({ t: Date.now(), event, detail })
        if (this.entries.length > 500) {
            this.entries.splice(0, this.entries.length - 500)
        }
        console.debug('[tab-groups]', event, detail ?? '')
    }
}
