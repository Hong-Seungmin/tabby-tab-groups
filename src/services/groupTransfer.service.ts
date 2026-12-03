import { Injectable } from '@angular/core'
import { ConfigService, NotificationsService, PlatformService, ProfilesService, SelectorService } from 'tabby-core'
import { ConnectMode, GroupTab, SavedGroup } from '../models'
import { GROUP_COLORS, needsStandby, stripSecrets, tokenForProfile, uid } from '../util'
import { GroupStoreService } from './groupStore.service'
import { t as tr } from '../i18n'

export const EXPORT_FORMAT = 'tabby-tabkit'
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
                favorite: !!g.favorite,
                activeIndex: g.activeIndex,
                tabs: g.tabs,
            }))
        return JSON.stringify({ format: EXPORT_FORMAT, version: EXPORT_VERSION, exportedAt: new Date().toISOString(), groups }, null, 2)
    }

    copyToClipboard (): void {
        this.platform.setClipboard({ text: this.exportText() })
        this.notifications.info(tr('transfer.copied', { count: this.store.saved.length }))
    }

    async exportToFile (): Promise<void> {
        const data = new TextEncoder().encode(this.exportText())
        const download = await this.platform.startDownload('tabkit-groups.json', 0o644, data.length)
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
            result.warnings.push(tr('transfer.notJson'))
            return this.report(result)
        }
        const groups: ImportGroup[] = Array.isArray(data) ? data : data?.groups
        if (!Array.isArray(groups)) {
            result.warnings.push(tr('transfer.noGroups'))
            return this.report(result)
        }
        const now = new Date().toISOString()
        const added: SavedGroup[] = []
        for (const g of groups) {
            if (!g?.name || !Array.isArray(g.tabs)) {
                result.warnings.push(tr('transfer.skippedInvalid'))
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
                name = tr('transfer.importedSuffix', { name })
            }
            added.push({
                id: uid(),
                name,
                color: g.color ?? GROUP_COLORS[(this.store.saved.length + added.length) % GROUP_COLORS.length],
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
                result.warnings.push(tr('transfer.profileNotFound', { group: groupName, profile: t.profile }))
                return null
            }
            token = tokenForProfile(JSON.parse(JSON.stringify(profile)))
        }
        if (!token?.type) {
            result.warnings.push(tr('transfer.tabWithoutProfile', { group: groupName }))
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
            this.notifications.info(tr('transfer.imported', { count: result.added.length, names: result.added.join(', ') }))
        }
        for (const w of result.warnings) {
            this.notifications.notice(`TabKit: ${w}`)
        }
        return result
    }

    /** Tabby 프로필 그룹을 골라 같은 구성의 저장된 그룹을 만든다 */
    async createFromProfileGroup (): Promise<SavedGroup | null> {
        const groups = (await this.profiles.getProfileGroups({ includeProfiles: true }))
            .filter(g => (g.profiles ?? []).length > 0)
        if (!groups.length) {
            this.notifications.notice(tr('transfer.noProfileGroups'))
            return null
        }
        const picked = await this.selector.show<any>(tr('transfer.pickProfileGroup'), groups.map(g => ({
            name: g.name,
            description: tr('transfer.profilesCount', { count: g.profiles!.length }),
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
            activeIndex: 0,
            tabs: picked.profiles.map((p: any) => ({
                token: tokenForProfile(JSON.parse(JSON.stringify(p))),
                connect: 'on-activate' as ConnectMode,
            })),
            createdAt: now,
            updatedAt: now,
        }
        await this.store.replaceAll([...this.store.saved, saved])
        this.notifications.info(tr('transfer.createdFromProfileGroup', { source: picked.name, name }))
        return saved
    }
}
