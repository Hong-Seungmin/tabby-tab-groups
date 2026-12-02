# Tab Groups for Tabby

[Tabby](https://tabby.sh) 터미널을 **끄기 전 모습 그대로** 다시 열고, 상황별 탭 묶음을 **그룹**으로 저장해 클릭 한 번으로 여는 플러그인입니다.

- 탭 순서, 이름, 색, 고정, 분할 배치, 활성 탭, 그룹까지 그대로 복원합니다.
- SSH처럼 인증이 필요한 탭은 **그 탭을 처음 열어 볼 때** 연결합니다. 그래서 인증 창이 다른 탭과 섞이지 않습니다.
- 탭바에 그룹 색과 이름표를 표시하고, 그룹 첫 탭을 끌면 그룹 전체가 함께 이동합니다.

> 대상: Tabby 1.0.234 이상 (데스크톱). 기획·설계 문서: [docs/PLAN.md](docs/PLAN.md)

## 설치

**Tabby 플러그인 관리자** (npm 배포 후): Settings → Plugins에서 `tab-groups`를 검색해 설치합니다.

**직접 설치**
1. `npm install && npm run build`
2. 이 폴더를 Tabby 플러그인 폴더에 `tabby-tab-groups`라는 이름으로 복사하거나 연결합니다.
   - 설치형: `%APPDATA%\tabby\plugins\node_modules\tabby-tab-groups`
   - portable: `<Tabby 폴더>\data\plugins\node_modules\tabby-tab-groups`
   - 필요한 것은 `package.json`과 `dist/`뿐입니다.
3. Tabby를 다시 시작합니다.

> Tabby 기본 설정 **Restore terminal tabs on app start**를 켜 두어도 됩니다. 그때는 탭을 Tabby가 복원하고, Tab Groups는 탭을 다시 열지 않습니다(두 번 열림 방지). 대신 복원된 탭에 그룹(이름·색·접힘)만 다시 지정합니다.
> 다만 Tabby 기본 복원은 대기 탭 없이 탭을 엽니다. 연결은 Tabby도 탭을 처음 볼 때 시작합니다. 탭 이름은 Tabby가 저장해 둔 시점의 것으로 돌아올 수 있습니다. Tab Groups의 세션 복원(기본 기능 끄기)을 쓰면 이런 차이가 없습니다.

## 사용법

| 하고 싶은 것 | 방법 |
|---|---|
| 그룹으로 저장 | 툴바 **Tab Groups** 버튼 → "모든 탭 / 현재 탭 / 현재 그룹 저장", 또는 탭 우클릭 → 그룹 |
| 그룹 열기 | 툴바 버튼 메뉴, 명령 팔레트("Tab Groups: … 열기"), 단축키 슬롯 1~9 |
| 그룹 정리 | 탭 우클릭 → 그룹 이름·색 변경, 이 탭 빼기, 그룹 해제, 그룹 전체 닫기 |
| 그룹 이동 | 그룹 첫 탭(이름표가 있는 탭)을 그룹 밖으로 끌어서 놓기 |
| 그룹 접기/펼치기 | 그룹 이름표 클릭, 탭 우클릭 → 그룹 접기, 단축키 |
| 그룹에 넣기·빼기 | 탭을 같은 그룹 탭 사이에 놓으면 합류하고, 그룹 밖으로 끌면 빠집니다 |
| 관리 | Settings → **Tab Groups** |

### 설정 (Settings → Tab Groups)
- **시작할 때**: 마지막 세션 복원 / 지정한 그룹 열기 / 물어보기 / 아무것도 하지 않음
- **종료 시 그룹 저장**: 끌 때 열린 그룹의 현재 상태를 저장된 그룹에 반영합니다. 끄면 저장된 그룹은 직접 저장한 상태로 유지됩니다.
- **활성화할 때 연결**: 로컬 셸을 뺀 탭(SSH·Telnet·Serial·RDP 등, 관리자 권한 셸 포함)을 대기 탭으로 열고, 처음 볼 때 연결합니다.
- **그룹 이동**: 그룹 첫 탭을 그룹 밖으로 끌면 그룹 전체가 이동합니다. 그룹 안에서 끌면 그 탭만 자리를 바꿉니다.
- **마지막 세션에 화면 내용 포함**: 끄기 전 터미널에 보이던 텍스트(스크롤백)를 저장해, 다시 열 때 "History restored" 표시와 함께 보여 줍니다. 실행 중이던 프로그램은 되살리지 않습니다. SSH·Telnet 같은 접속 탭은 Tabby 프로필 옵션 **Clear terminal after connection**(기본 켜짐)이 연결 직후 화면을 지우므로, 내용을 남기려면 그 옵션을 꺼야 합니다.
- **저장된 그룹**:
  - 색, 이름, 즐겨찾기, 열기 방식(추가/교체), 순서(= 단축키 슬롯), 복제, 삭제
  - 탭별로 이름, 색, 연결 방식, 순서, 빼기
- **가져오기·내보내기**: JSON 파일 또는 클립보드로 주고받습니다. 프로필 그룹으로 그룹을 만들 수도 있습니다.
- **이전 세션 기록**: 최근 5번의 종료 시점 세션을 다시 열 수 있습니다.

### 단축키
Settings → Hotkeys에서 "Tab Groups"를 검색합니다. 기본 키는 비어 있습니다.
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
UI에서 내보낸 파일은 Tabby 복원 토큰(`token`)을 그대로 담고 있어 분할 배치까지 옮겨집니다.

## 하지 않는 것
- 원격 셸의 실행 상태(실행 중이던 프로그램, 환경변수) 복원: 앱을 끄면 연결이 끊기므로 불가능합니다.
- 탭이 열린 뒤 명령 자동 입력: 키 입력을 흉내 내면 인증 전 입력, 중복 실행 같은 부작용이 있어 지원하지 않습니다.
- 분할 탭 안에 인증이 필요한 pane이 여러 개 있으면 인증 창이 차례로 겹쳐 뜹니다. 창마다 `user@host`가 표시됩니다.

## 다른 플러그인 개발자용: 탭 상태 저장 API
Tabby 복원 토큰 밖에 탭별 상태를 두는 플러그인은 `TabStateContributor`를 구현하면 Tab Groups가 함께 저장하고 복원합니다.
```ts
import { TabStateContributor } from 'tabby-tab-groups'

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
