import { Injectable, NgZone } from '@angular/core'
import { AppService, BaseTabComponent, ConfigService } from 'tabby-core'
import { AutoGroupConfig, AutoGroupField, AutoGroupRule } from '../models'
import { GroupRuntimeService } from './groupRuntime.service'
import { GroupStoreService } from './groupStore.service'
import { TabKitLogService } from './log.service'
import { TabOrderService } from './tabOrder.service'
import { I18nKey } from '../i18n'

/** 새 탭이 열린 뒤 제목·프로필이 자리 잡기를 기다리는 시간 */
const SETTLE_MS = 400

export const AUTO_GROUP_FIELDS: { value: AutoGroupField, label: I18nKey }[] = [
    { value: 'host', label: 'field.host' },
    { value: 'userHost', label: 'field.userHost' },
    { value: 'profile', label: 'field.profile' },
    { value: 'profileGroup', label: 'field.profileGroup' },
    { value: 'title', label: 'field.title' },
]

/**
 * 자동 그룹 배정: 그룹 밖에서 새로 열린 탭이 규칙(정규식)에 맞으면 그 그룹에 넣는다.
 * - 위에서부터 처음 맞는 규칙 하나만 쓴다.
 * - 그 이름의 그룹이 열려 있으면 그 그룹 끝에, 없으면 같은 이름의 저장된 그룹(색 포함)이나 새 그룹을 만든다.
 * - TabKit이 그룹·세션을 여는 중, 시작 복원 중, 분할 pane을 탭바로 끌어낸 탭에는 쓰지 않는다 (사용자가 놓은 자리를 존중).
 */
@Injectable({ providedIn: 'root' })
export class AutoGroupService {
    private installed = false
    /** 시작 복원이 끝나기 전에는 쓰지 않는다 */
    ready = false
    /** 분할 pane 끌어내기 중 (GroupDragHandler가 알려 준다) */
    paneDragging = false
    /** 새 탭이 아닌 탭 (대기 탭이 실제 탭으로 바뀐 것 등) */
    private skipped = new WeakSet<BaseTabComponent>()

    constructor (
        private app: AppService,
        private config: ConfigService,
        private runtime: GroupRuntimeService,
        private store: GroupStoreService,
        private tabOrder: TabOrderService,
        private logger: TabKitLogService,
        private zone: NgZone,
    ) { }

    private get cfg (): AutoGroupConfig {
        return this.config.store.tabkit.autoGroup
    }

    install (): void {
        if (this.installed) {
            return
        }
        this.installed = true
        this.app.tabOpened$.subscribe(tab => {
            // TabKit이 여는 탭(그룹·세션 열기)과 pane 끌어내기는 여는 순간에 걸러낸다
            if (!this.ready || this.tabOrder.isSuspended || this.paneDragging || this.skipped.has(tab)) {
                return
            }
            this.zone.runOutsideAngular(() => setTimeout(() => this.zone.run(() => this.apply(tab)), SETTLE_MS))
        })
    }

    /** 이 탭은 자동 배정하지 않는다 (탭바에 넣기 전에 부른다) */
    skip (tab: BaseTabComponent): void {
        this.skipped.add(tab)
    }

    /** 규칙 하나가 맞는지 (잘못된 정규식은 맞지 않음) */
    matches (rule: AutoGroupRule, tab: BaseTabComponent): boolean {
        if (!rule.enabled || !rule.pattern || !rule.group) {
            return false
        }
        const re = compile(rule.pattern)
        return !!re && this.valuesOf(tab, rule.field).some(v => re.test(v))
    }

    /** 탭(분할이면 모든 pane)에서 규칙이 볼 값들 */
    valuesOf (tab: BaseTabComponent, field: AutoGroupField): string[] {
        const panes: any[] = typeof (tab as any).getAllTabs === 'function' ? (tab as any).getAllTabs() : [tab]
        if (field === 'title') {
            return [tab.customTitle || tab.title || '']
        }
        return panes.map(p => {
            const profile = p.profile
            const o = profile?.options ?? {}
            switch (field) {
                case 'host': return o.host ?? ''
                case 'userHost': return o.host ? `${o.user ?? ''}@${o.host}` : ''
                case 'profile': return profile?.name ?? ''
                case 'profileGroup': return this.profileGroupName(profile?.group)
                default: return ''
            }
        }).filter(v => v)
    }

    private profileGroupName (id: string | undefined): string {
        if (!id) {
            return ''
        }
        const g = (this.config.store.groups ?? []).find((x: any) => x.id === id)
        return g?.name ?? id
    }

    ruleFor (tab: BaseTabComponent): AutoGroupRule | null {
        if (!this.cfg?.enabled) {
            return null
        }
        return (this.cfg.rules ?? []).find(r => this.matches(r, tab)) ?? null
    }

    apply (tab: BaseTabComponent): void {
        if (!this.app.tabs.includes(tab) || this.runtime.groupIdOf(tab)) {
            return
        }
        const rule = this.ruleFor(tab)
        if (!rule) {
            return
        }
        let group = [...this.runtime.groups.values()].find(g => g.name === rule.group && this.runtime.groupMembers(g.instanceId).length > 0)
        if (!group) {
            const saved = this.store.saved.find(s => s.name === rule.group)
            group = this.runtime.createGroup(saved ?? null, rule.group)
        }
        this.runtime.addToGroup(tab, group.instanceId)
        this.logger.log('auto-grouped', { title: tab.customTitle || tab.title, group: group.name, pattern: rule.pattern })
    }
}

/** 정규식을 만든다. 대소문자는 구분하지 않는다. 잘못된 식이면 null */
export function compile (pattern: string): RegExp | null {
    try {
        return new RegExp(pattern, 'i')
    } catch {
        return null
    }
}
