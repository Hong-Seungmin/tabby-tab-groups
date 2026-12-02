# TabKit for Tabby

[Tabby](https://tabby.sh) 터미널의 **탭 관리** 플러그인입니다. 현재 제공하는 기능은 아래와 같습니다.

- **탭 그룹**: 탭을 그룹으로 묶고 저장해 두었다가 클릭 한 번으로 엽니다. 그룹마다 이름표·색이 있고, 접고 펼칠 수 있으며, 이름표를 끌어 그룹 전체를 옮깁니다.
- **세션 복원**: 끄기 전 탭 순서, 이름, 색, 분할 배치, 그룹, 활성 탭을 그대로 다시 엽니다. 이전 세션 기록에서 다시 열 수도 있습니다.
- **툴바 이름**: SSH·Telnet·Serial 탭 위쪽 툴바에 표시되는 이름(`root@10.0.0.1:22` 등)을 프로필 이름·탭 이름·직접 정한 형식으로 바꿉니다.
- **활성화할 때 연결**: SSH처럼 인증이 필요한 탭은 **그 탭을 처음 열어 볼 때** 연결합니다. 그래서 인증 창이 다른 탭과 섞이지 않습니다.

> 대상: Tabby 1.0.234 이상 (데스크톱). 기획·설계 문서: [docs/PLAN.md](docs/PLAN.md)
> 0.2.0 이하의 이름은 **Tab Groups**(`tabby-tab-groups`)였습니다. TabKit으로 바꿔 설치하면 저장된 그룹·설정·세션 기록·단축키가 자동으로 옮겨집니다. 옛 플러그인 폴더는 지워 주세요 (둘 다 있으면 두 플러그인이 함께 동작합니다).

## 화면

| 펼친 그룹과 접힌 그룹(G2) | 그룹 이름표를 끄는 중 (미리보기) | 설정 → 시작할 때 열 그룹 |
|---|---|---|
| ![](docs/screenshot-collapsed.png) | ![](docs/screenshot-group-drag.png) | ![](docs/screenshot-startup-groups.png) |

## 설치

**Tabby 플러그인 관리자** (npm 배포 후): Settings → Plugins에서 `tabkit`을 검색해 설치합니다.

**직접 설치**
1. `npm install --legacy-peer-deps && npm run build`
2. 이 폴더를 Tabby 플러그인 폴더에 `tabby-tabkit`이라는 이름으로 복사합니다.
   - 설치형: `%APPDATA%\tabby\plugins\node_modules\tabby-tabkit`
   - portable: `<Tabby 폴더>\data\plugins\node_modules\tabby-tabkit`
   - 필요한 것은 `package.json`과 `dist/`뿐입니다.
3. Tabby를 다시 시작합니다.

## 사용법

| 하고 싶은 것 | 방법 |
|---|---|
| 그룹 만들기 | 탭 우클릭 → **TabKit → 새 그룹 만들기** |
| 그룹에 넣기·빼기 | 탭 우클릭 → TabKit → 그룹에 추가 / 이 탭을 그룹에서 빼기, 또는 탭을 같은 그룹 탭 사이로 끌어 넣고 그룹 밖으로 끌어 빼기 |
| 그룹 상태 저장 | 탭 우클릭 → TabKit → 그룹 상태 저장 (종료 시 자동 저장도 가능) |
| 그룹 접기/펼치기 | 탭바의 **그룹 이름표 클릭**, 우클릭 메뉴, 단축키 (접으면 이름표만 남습니다) |
| 그룹 전체 이동 | 그룹 **이름표를 끌기**. 다른 그룹은 덩어리로 비켜서며 놓일 자리를 미리 보여 줍니다(Esc 취소). 탭을 끌면 그 탭만 움직입니다 |
| 그룹·이전 세션 열기 | 탭 우클릭 → TabKit → 저장된 그룹 열기, 툴바의 TabKit 버튼, 명령 팔레트, 단축키 슬롯 1~9 |
| 그룹 제거 | 탭 우클릭 → TabKit → 그룹 제거 (탭은 그대로 둠). 탭까지 닫으려면 맨 아래 "그룹의 탭 모두 닫기…" (확인 후 닫음) |
| 관리 | Settings → **TabKit** (일반 / 탭 그룹) |

### 설정 (Settings → TabKit)
**일반**
- **시작할 때**: 마지막 세션 복원 / 지정한 그룹 열기(토글로 고르고 ⠿를 끌어 여는 순서 지정) / 물어보기 / 아무것도 하지 않음
  - Tabby 기본 설정 **Restore terminal tabs on app start**(앱 시작 시 터미널 탭 복원)가 켜져 있으면 탭은 Tabby가 복원합니다. 이때 TabKit은 이 동작을 쓰지 않고(비활성화로 표시) 복원된 탭에 그룹(이름·색·접힘)만 다시 지정합니다.
- **잘못 뜬 빈 Tabby 창 바로 닫기**: Windows에서 Tabby가 로컬 셸을 닫을 때 Tabby 전체가 하나 더 떠서 빈 창이 잠깐 보이는 Tabby 자체 문제를 줄입니다(아래 참고).
- **이전 세션 기록**: 종료할 때의 탭 상태를 최근 5개까지 남깁니다. 같은 상태로 다시 종료하면 새로 쌓지 않고 시각만 갱신해 맨 위로 올립니다. 설정에서는 기록을 제거만 하고, 여는 것은 툴바 메뉴나 시작할 때 "물어보기"에서 합니다.

**탭 그룹**
- 종료 시 그룹 상태 저장, 활성화할 때 연결, 이름표로 그룹 이동
- 저장된 그룹: 색·이름·즐겨찾기·열기 방식(추가/교체)·복제·삭제, ⠿를 끌어 순서(= 단축키 슬롯) 변경
  - 탭별 이름·색·연결 방식·순서·빼기
  - 이름·색을 바꾸면 열려 있는 그룹과 탭에도 바로 적용됩니다.
- 가져오기·내보내기(JSON), 프로필 그룹으로 그룹 만들기

**툴바**
- 툴바 이름 바꾸기(켜기/끄기). 끄면 Tabby 원래 이름으로 돌아갑니다.
- 기본 이름: Tabby 원래 이름 / 프로필 이름 / 탭 이름 / 프로필 이름 (사용자@호스트) / 탭 이름 - 호스트 / 사용자 지정
  - 변수: `{name}` 프로필 이름, `{title}` 탭 이름, `{group}` 그룹 이름, `{user}` 사용자, `{host}` 호스트, `{port}` 포트
- 프로필별 이름: 프로필마다 다른 형식을 정합니다. 기본 이름보다 우선합니다.
- Tabby 화면 구조를 바꾸지 않고, 원래 이름을 숨긴 뒤 그 자리에 새 이름을 보여 줍니다. 원래 이름은 새 이름에 마우스를 올리면 보입니다.

**빈 창이 잠깐 떴다 사라지는 문제**
- Tabby 1.0.234는 Windows에서 로컬 셸(ConPTY)을 닫을 때 node-pty가 보조 스크립트를 `Tabby.exe`로 실행해, 보조 스크립트 대신 Tabby 전체가 하나 더 뜹니다. 이 인스턴스는 몇 초 뒤 강제로 닫힙니다.
- TabKit은 그런 인스턴스에서는 그룹 열기·저장을 하지 않고, 설정이 켜져 있으면 바로 끝냅니다. 플러그인이 로드되기 전까지 1~2초는 창이 보일 수 있습니다.

### 단축키
Settings → Hotkeys에서 "TabKit"을 검색합니다. 기본 키는 비어 있습니다.
- 메뉴 열기
- 모든 탭 저장
- 현재 그룹 저장
- 현재 그룹 접기/펼치기
- 1~9번 그룹 열기

### 인증
- 인증정보가 Tabby(Vault·비밀번호 저장소)에 있으면 자동으로 로그인합니다.
- 없으면 **그 탭을 활성화할 때** Tabby 인증 창이 뜹니다. 인증 창이 떠 있는 동안에는 탭 전환이 막힙니다. 창 밖을 클릭하면 인증이 취소되고 같은 탭에 다시 뜹니다.
- 플러그인은 비밀번호를 저장하지 않습니다. 저장 내용과 내보내기 파일에서 `password`·`passphrase` 필드를 제거합니다.

### 가져오기 형식
```json
{
  "groups": [
    {
      "name": "운영 점검",
      "openMode": "append",
      "tabs": [
        { "profile": "prod-db-01", "title": "DB", "color": "#e5484d" },
        { "profile": "prod-web-01" }
      ]
    }
  ]
}
```

## 하지 않는 것
- 원격 셸의 실행 상태(실행 중이던 프로그램, 환경변수) 복원: 앱을 끄면 연결이 끊기므로 불가능합니다.
- 탭이 열린 뒤 명령 자동 입력: 키 입력을 흉내 내면 인증 전 입력, 중복 실행 같은 부작용이 있어 지원하지 않습니다.
- 분할 탭 안에 인증이 필요한 pane이 여러 개 있으면 인증 창이 차례로 겹쳐 뜹니다. 창마다 `user@host`가 표시됩니다.

## 다른 플러그인 개발자용: 탭 상태 저장 API
Tabby 복원 토큰 밖에 탭별 상태를 두는 플러그인은 `TabStateContributor`를 구현하면 TabKit이 함께 저장하고 복원합니다.
```ts
import { TabStateContributor } from 'tabby-tabkit'

@Injectable()
export class MyContributor extends TabStateContributor {
    id = 'my-plugin'
    async capture (tab) { return { enabled: tab['myState'] } }
    async restore (tab, data) { tab['myState'] = data.enabled }
}
// NgModule providers: { provide: TabStateContributor, useClass: MyContributor, multi: true }
```

## 개발
```bash
npm install --legacy-peer-deps
npm run check        # typecheck + 템플릿 검사 + 빌드
```
- `tools/check/templates.js`: 컴포넌트 템플릿을 미리 파싱합니다. Tabby는 템플릿을 실행 시점에 컴파일하므로 템플릿 오류 하나가 Tabby 시작을 막습니다.
- `tools/harness/`: 테스트용 Tabby를 **별도 Windows 데스크톱**에서 띄우고(`launch-hidden.ps1`) CDP로만 조작하는 회귀 테스트입니다. 작업 화면과 마우스·키보드를 건드리지 않습니다. 시나리오는 `scenarios/regression-*.js`, 포트는 `TABBY_CDP_PORT`(기본 9334)입니다.
- `tools/ssh-server/`: 접속·인증 시도를 기록하는 로컬 SSH 서버(127.0.0.1:2222)입니다. 호스트 키는 실행할 때 생성됩니다.
- 테스트용 Tabby는 사용 중인 Tabby를 복사해 빈 `data/` 폴더로 실행합니다. 설정에 `enableAutomaticUpdates: false`를 넣어야 합니다. 넣지 않으면 종료할 때 대기 중인 업데이트 설치 파일이 실행됩니다.

## 라이선스
MIT
