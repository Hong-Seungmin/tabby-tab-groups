import { Injectable } from '@angular/core'
import { AppService, BaseTabComponent } from 'tabby-core'

/**
 * 탭 순서 추적.
 * 플러그인이 직접 바꾼 순서는 그룹 이동 판정에서 제외해야 하므로, 변경 중에는 추적을 멈춘다.
 * (Tabby 1.0.234에는 moveTabToIndex가 없어 app.tabs를 직접 재배치한다)
 */
@Injectable({ providedIn: 'root' })
export class TabOrderService {
    /** 마지막으로 확인한 탭 순서 */
    lastOrder: BaseTabComponent[] = []
    private suspended = 0

    constructor (private app: AppService) { }

    get isSuspended (): boolean {
        return this.suspended > 0
    }

    /** fn 실행 중에는 순서 변경을 사용자 동작으로 보지 않는다 */
    async withoutTracking<T> (fn: () => Promise<T> | T): Promise<T> {
        this.suspended++
        try {
            return await fn()
        } finally {
            this.suspended--
            this.resync()
        }
    }

    applyOrder (order: BaseTabComponent[]): void {
        this.suspended++
        try {
            this.app.tabs.splice(0, this.app.tabs.length, ...order)
            this.app.emitTabsChanged()
        } finally {
            this.suspended--
        }
        this.resync()
    }

    resync (): void {
        this.lastOrder = [...this.app.tabs]
    }
}
