import { Injectable } from '@angular/core'
import { ConfigService, NotificationsService, PlatformService, ProfilesService, SelectorService } from 'tabby-core'
import { ConnectMode, GroupTab, OpenMode, SavedGroup } from '../models'
import { GROUP_COLORS, needsStandby, stripSecrets, tokenForProfile, uid } from '../util'
import { GroupStoreService } from './groupStore.service'

export const EXPORT_FORMAT = 'tabby-tab-groups'
export const EXPORT_VERSION = 1

/**
 * 가져오기 파일의 탭 항목.
 * - UI로 저장해 내보낸 파일은 `token`(Tabby 복원 토큰)을 그대로 담는다.
 * - 직접 작성할 때는 `profile`(프로필 이름 또는 id)만 써도 된다.
 */
interface ImportTab {
    token?: any
    profile?: string
    title?: string
    color?: string
    connect?: ConnectMode
}

interface ImportGroup {
    name: string
    color?: string
    openMode?: OpenMode
    favorite?: boolean
    activeIndex?: number
    tabs: ImportTab[]
}

export interface ImportResult {
    added: string[]
    warnings: string[]
}

/** 가져오기/내보내기 (F8), 프로필 그룹 → 저장된 그룹 */
@Injectable({ providedIn: 'root' })
export class GroupTransferService {
    constructor (
        private config: ConfigService,
        private platform: PlatformService,
        private profiles: ProfilesService,
        private selector: SelectorService,
        private notifications: NotificationsService,
        private store: GroupStoreService,
    ) { }

    exportText (ids?: string[]): string {
        const groups = this.store.saved
            .filter(g => !ids || ids.includes(g.id))
            .map(g => stripSecrets({
                name: g.name,
                color: g.color,
                openMode: g.openMode ?? 'append',
                favorite: !!g.favorite,
                activeIndex: g.activeIndex,
                tabs: g.tabs,
            }))
        return JSON.stringify({ format: EXPORT_FORMAT, version: EXPORT_VERSION, exportedAt: new Date().toISOString(), groups }, null, 2)
    }

    copyToClipboard (): void {
        this.platform.setClipboard({ text: this.exportText() })
        this.notifications.info(`Tab Groups: 저장된 그룹 ${this.store.saved.length}개를 클립보드에 복사했습니다.`)
    }

    async exportToFile (): Promise<void> {
        const data = new TextEncoder().encode(this.exportText())
        const download = await this.platform.startDownload('tab-groups.json', 0o644, data.length)
        if (!download) {
            return
        }
        await download.write(data)
        download.close()
    }

    async importFromFile (): Promise<ImportResult | null> {
        const [upload] = await this.platform.startUpload({ multiple: false })
        if (!upload) {
            return null
        }
        const text = new TextDecoder().decode(await upload.readAll())
        return this.importText(text)
    }

    async importFromClipboard (): Promise<ImportResult> {
        return this.importText(this.platform.readClipboard())
    }

    /** JSON을 읽어 저장된 그룹으로 추가한다. 같은 이름은 " (가져옴)"을 붙여 따로 추가한다 (기존 그룹을 덮어쓰지 않음) */
    async importText (text: string): Promise<ImportResult> {
        const result: ImportResult = { added: [], warnings: [] }
        let data: any
        try {
            data = JSON.parse(text)
        } catch {
            result.warnings.push('JSON 형식이 아닙니다.')
            return this.report(result)
        }
        const groups: ImportGroup[] = Array.isArray(data) ? data : data?.groups
        if (!Array.isArray(groups)) {
            result.warnings.push('groups 목록이 없습니다.')
            return this.report(result)
        }
        const now = new Date().toISOString()
        const added: SavedGroup[] = []
        for (const g of groups) {
            if (!g?.name || !Array.isArray(g.tabs)) {
                result.warnings.push('이름이나 탭 목록이 없는 항목을 건너뛰었습니다.')
                continue
            }
            const tabs: GroupTab[] = []
            for (const t of g.tabs) {
                const tab = this.toGroupTab(t, g.name, result)
                if (tab) {
                    tabs.push(tab)
                }
            }
            let name = g.name
            while (this.store.findByName(name) || added.some(a => a.name === name)) {
                name = `${name} (가져옴)`
            }
            added.push({
                id: uid(),
                name,
                color: g.color ?? GROUP_COLORS[(this.store.saved.length + added.length) % GROUP_COLORS.length],
                openMode: g.openMode === 'replace' ? 'replace' : 'append',
                favorite: !!g.favorite,
                activeIndex: Math.min(Math.max(g.activeIndex ?? 0, 0), Math.max(tabs.length - 1, 0)),
                tabs,
                createdAt: now,
                updatedAt: now,
            })
        }
        if (added.length) {
            await this.store.replaceAll([...this.store.saved, ...added])
        }
        result.added = added.map(a => a.name)
        return this.report(result)
    }

    private toGroupTab (t: ImportTab, groupName: string, result: ImportResult): GroupTab | null {
        let token = t?.token
        if (!token && t?.profile) {
            const profile = (this.config.store.profiles ?? []).find((p: any) => p.id === t.profile || p.name === t.profile)
            if (!profile) {
                result.warnings.push(`"${groupName}": 프로필 "${t.profile}"을(를) 찾지 못해 건너뛰었습니다.`)
                return null
            }
            token = tokenForProfile(JSON.parse(JSON.stringify(profile)))
        }
        if (!token?.type) {
            result.warnings.push(`"${groupName}": token이나 profile이 없는 탭을 건너뛰었습니다.`)
            return null
        }
        token = stripSecrets({ ...token })
        if (t.title) {
            token.tabCustomTitle = t.title
        }
        if (t.color) {
            token.tabColor = t.color
        }
        const connect: ConnectMode = t.connect === 'immediate' && !needsStandby(token) ? 'immediate' : (t.connect ?? 'on-activate')
        return { token, connect }
    }

    private report (result: ImportResult): ImportResult {
        if (result.added.length) {
            this.notifications.info(`Tab Groups: ${result.added.length}개 그룹을 가져왔습니다 (${result.added.join(', ')}).`)
        }
        for (const w of result.warnings) {
            this.notifications.notice(`Tab Groups: ${w}`)
        }
        return result
    }

    /** Tabby 프로필 그룹을 골라 같은 구성의 저장된 그룹을 만든다 */
    async createFromProfileGroup (): Promise<SavedGroup | null> {
        const groups = (await this.profiles.getProfileGroups({ includeProfiles: true }))
            .filter(g => (g.profiles ?? []).length > 0)
        if (!groups.length) {
            this.notifications.notice('Tab Groups: 프로필이 들어 있는 프로필 그룹이 없습니다.')
            return null
        }
        const picked = await this.selector.show<any>('어떤 프로필 그룹으로 만들까요?', groups.map(g => ({
            name: g.name,
            description: `프로필 ${g.profiles!.length}개`,
            result: g,
        }))).catch(() => null)
        if (!picked) {
            return null
        }
        const now = new Date().toISOString()
        let name = picked.name
        while (this.store.findByName(name)) {
            name = `${name} (2)`
        }
        const saved: SavedGroup = {
            id: uid(),
            name,
            color: GROUP_COLORS[this.store.saved.length % GROUP_COLORS.length],
            openMode: 'append',
            activeIndex: 0,
            tabs: picked.profiles.map((p: any) => ({
                token: tokenForProfile(JSON.parse(JSON.stringify(p))),
                connect: 'on-activate' as ConnectMode,
            })),
            createdAt: now,
            updatedAt: now,
        }
        await this.store.replaceAll([...this.store.saved, saved])
        this.notifications.info(`Tab Groups: 프로필 그룹 "${picked.name}"으로 그룹 "${name}"을(를) 만들었습니다.`)
        return saved
    }
}
