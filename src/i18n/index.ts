import { en } from './en'
import { ko } from './ko'
import { ja } from './ja'
import { zhCN } from './zh-CN'
import { zhTW } from './zh-TW'
import { de } from './de'
import { fr } from './fr'
import { es } from './es'
import { ru } from './ru'
import { pt } from './pt'

/** 번역 키 (영어 목록이 기준) */
export type I18nKey = keyof typeof en
/** 한 언어의 번역. 없는 키는 영어로 보인다. 복수형은 "키|one", "키|few" 처럼 Intl.PluralRules 분류를 붙인다 */
export type Catalog = Partial<Record<string, string>>

/** 지원 언어: 코드 → [번역, Intl 로캘] */
const CATALOGS: Record<string, [Catalog, string]> = {
    en: [en, 'en'],
    ko: [ko, 'ko'],
    ja: [ja, 'ja'],
    'zh-CN': [zhCN, 'zh-CN'],
    'zh-TW': [zhTW, 'zh-TW'],
    de: [de, 'de'],
    fr: [fr, 'fr'],
    es: [es, 'es'],
    ru: [ru, 'ru'],
    pt: [pt, 'pt'],
}

export const SUPPORTED_LANGUAGES = Object.keys(CATALOGS)

let current = 'en'

/** Tabby 언어 코드(ko-KR, zh-TW, pt-BR 등)를 지원 언어로 고른다. 없으면 영어 */
export function pickLanguage (code: string | null | undefined): string {
    if (!code) {
        return 'en'
    }
    const c = code.replace('_', '-')
    if (CATALOGS[c]) {
        return c
    }
    const lower = c.toLowerCase()
    if (lower.startsWith('zh')) {
        return /-(tw|hk|mo|hant)/.test(lower) ? 'zh-TW' : 'zh-CN'
    }
    const base = lower.split('-')[0]
    return CATALOGS[base] ? base : 'en'
}

export function setLanguage (code: string | null | undefined): void {
    current = pickLanguage(code)
}

export function getLanguage (): string {
    return current
}

/** 지금 언어의 Intl 로캘 (날짜·시각 표시용) */
export function intlLocale (): string {
    return CATALOGS[current][1]
}

function lookup (lang: string, key: string, count: number | undefined): string | undefined {
    const [catalog, locale] = CATALOGS[lang]
    if (typeof count === 'number') {
        const rule = new Intl.PluralRules(locale).select(count)
        const plural = catalog[`${key}|${rule}`]
        if (plural !== undefined) {
            return plural
        }
    }
    return catalog[key]
}

/**
 * 번역. {name} 같은 자리표시를 params로 채운다. params.count가 숫자면 복수형을 고른다.
 * 지금 언어에 없으면 영어, 영어에도 없으면 키를 그대로 보인다.
 */
export function t (key: I18nKey, params?: Record<string, string | number>): string {
    const count = typeof params?.count === 'number' ? params.count : undefined
    const text = lookup(current, key, count) ?? lookup('en', key, count) ?? key
    if (!params) {
        return text
    }
    return text.replace(/\{(\w+)\}/g, (m, name) => params[name] !== undefined ? String(params[name]) : m)
}
