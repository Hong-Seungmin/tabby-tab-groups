import { Injectable } from '@angular/core'
import { AppService, BaseTabComponent, ConfigService } from 'tabby-core'
import { ConnectMode, SavedGroup, TabGroupsConfig } from '../models'
import { GROUP_COLORS, uid } from '../util'
import { GroupRuntimeService } from './groupRuntime.service'
import { TabGroupsLogService } from './log.service'
import { TabSnapshotService } from './tabSnapshot.service'

/** 저장된 그룹 (config.yaml의 tabGroups.saved) */
@Injectable({ providedIn: 'root' })
export class GroupStoreService {
    constructor (
        private app: AppService,
        private config: ConfigService,
        private snapshot: TabSnapshotService,
        private runtime: GroupRuntimeService,
        private logger: TabGroupsLogService,
    ) { }

    get cfg (): TabGroupsConfig {
        return this.config.store.tabGroups
    }

    get saved (): SavedGroup[] {
        return this.cfg.saved
    }

    find (id: string): SavedGroup | undefined {
        return this.cfg.saved.find(s => s.id === id)
    }

    /** 탭들을 새 저장된 그룹으로 저장하고, 그 탭들을 열린 그룹으로 묶는다 */
    async saveTabsAsGroup (name: string, tabs: BaseTabComponent[]): Promise<SavedGroup> {
        const saved: SavedGroup = {
            id: uid(),
            name,
            color: GROUP_COLORS[this.cfg.saved.length % GROUP_COLORS.length],
            tabs: await this.snapshot.captureTabs(tabs),
            activeIndex: Math.max(0, tabs.indexOf(this.app.activeTab!)),
            updatedAt: new Date().toISOString(),
        }
        this.cfg.saved = [...this.cfg.saved, saved]
        await this.config.save()
        const group = this.runtime.createGroup(saved)
        for (const t of tabs) {
            this.runtime.assign(t, group.instanceId)
        }
        this.runtime.normalize()
        this.logger.log('group-saved', { name, tabs: saved.tabs.length })
        return saved
    }

    /** 열린 그룹의 현재 상태를 연결된 저장된 그룹에 덮어쓴다 */
    async updateFromOpenGroup (instanceId: string, reason: string): Promise<boolean> {
        const group = this.runtime.groups.get(instanceId)
        if (!group?.savedGroupId) {
            return false
        }
        const members = this.runtime.groupMembers(instanceId)
        if (!members.length) {
            return false
        }
        const list = this.cfg.saved.map(s => ({ ...s }))
        const saved = list.find(s => s.id === group.savedGroupId)
        if (!saved) {
            return false
        }
        // 탭별 연결 방식은 사용자가 정한 값을 유지한다
        const prevConnect = new Map<string, ConnectMode>()
        saved.tabs.forEach(t => prevConnect.set(this.snapshot.tokenKey(t.token), t.connect))
        saved.tabs = (await this.snapshot.captureTabs(members)).map(t => ({
            ...t,
            connect: prevConnect.get(this.snapshot.tokenKey(t.token)) ?? t.connect,
        }))
        saved.name = group.name
        saved.color = group.color
        const active = members.indexOf(this.app.activeTab!)
        saved.activeIndex = active >= 0 ? active : saved.activeIndex
        saved.updatedAt = new Date().toISOString()
        this.cfg.saved = list
        await this.config.save()
        this.logger.log('saved-group-updated', { reason, name: saved.name, tabs: saved.tabs.length })
        return true
    }

    async remove (id: string): Promise<void> {
        this.cfg.saved = this.cfg.saved.filter(s => s.id !== id)
        await this.config.save()
    }

    async save (): Promise<void> {
        await this.config.save()
    }
}
