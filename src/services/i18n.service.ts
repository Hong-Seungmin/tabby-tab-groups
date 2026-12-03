import { Injectable } from '@angular/core'
import { ConfigService, LocaleService } from 'tabby-core'
import { Subject } from 'rxjs'
import { getLanguage, setLanguage } from '../i18n'

/**
 * TabKit 화면 언어를 Tabby 언어 설정(Settings → Application → Language)에 맞춘다.
 * 지원하지 않는 언어면 영어로 보인다. 언어가 바뀌면 changed$로 알려 탭바 이름표 등을 다시 그린다.
 * 메뉴·알림은 그때그때 만들므로 바로 바뀌고, 단축키·명령 팔레트 이름은 Tabby가 시작할 때 읽으므로 다시 시작해야 바뀐다.
 */
@Injectable({ providedIn: 'root' })
export class I18nService {
    readonly changed$ = new Subject<string>()

    constructor (locale: LocaleService, config: ConfigService) {
        // Tabby가 아직 언어를 정하기 전일 수 있으므로 설정 → 시스템 언어 순으로 먼저 맞춘다
        setLanguage(locale.getLocale() || config.store.language || navigator.language)
        locale.localeChanged$.subscribe(lang => {
            const before = getLanguage()
            setLanguage(lang)
            if (getLanguage() !== before) {
                this.changed$.next(getLanguage())
            }
        })
    }

    get language (): string {
        return getLanguage()
    }
}
