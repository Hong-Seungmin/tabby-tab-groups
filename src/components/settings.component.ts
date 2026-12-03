import { Component } from '@angular/core'
import { AppService, BaseTabComponent, ConfigService } from 'tabby-core'
import { AutoGroupConfig, AutoGroupRule, GroupTab, SavedGroup, TabKitConfig, ToolbarConfig } from '../models'
import { GroupActionsService } from '../services/groupActions.service'
import { GroupRuntimeService } from '../services/groupRuntime.service'
import { GroupStoreService } from '../services/groupStore.service'
import { GroupTransferService } from '../services/groupTransfer.service'
import { SessionHistoryEntry, SessionRestoreService } from '../services/sessionRestore.service'
import { AUTO_GROUP_FIELDS, AutoGroupService, compile } from '../services/autoGroup.service'
import { WorkspaceService } from '../services/workspace.service'
import { SERVER_INFO_EXAMPLES } from '../services/serverInfo.service'
import { ServerInfoConfig } from '../models'
import { COPY_PRESETS, TOOLBAR_PRESETS, TOOLBAR_VARIABLES, ToolbarNameService } from '../services/toolbarName.service'
import { GROUP_COLOR_NAMES, GROUP_COLORS, needsStandby, uid } from '../util'

/**
 * Settings → TabKit. "일반"(시작·세션), "탭 그룹", "툴바" 탭으로 나눈다.
 * 주의: 템플릿 안에 중괄호를 그대로 쓰면 Angular가 ICU 문법으로 해석해 Tabby 시작이 실패한다 (CI 템플릿 검사).
 */
@Component({
    selector: 'tabkit-settings',
    template: `
<div class="tk-settings">
    <h3 class="mb-3">TabKit</h3>
    <ul class="nav nav-tabs mb-3">
        <li class="nav-item"><a class="nav-link" href="#" [class.active]="section === 'general'" (click)="$event.preventDefault(); section = 'general'">일반</a></li>
        <li class="nav-item"><a class="nav-link" href="#" [class.active]="section === 'groups'" (click)="$event.preventDefault(); section = 'groups'">탭 그룹</a></li>
        <li class="nav-item"><a class="nav-link" href="#" [class.active]="section === 'toolbar'" (click)="$event.preventDefault(); section = 'toolbar'">툴바</a></li>
    </ul>

    <!-- ============================== 일반 ============================== -->
    <div *ngIf="section === 'general'">
        <div class="alert alert-info" *ngIf="builtinRestore">
            Tabby 기본 설정 <b>Restore terminal tabs on app start</b>(앱 시작 시 터미널 탭 복원)가 켜져 있어 탭은 Tabby가 복원합니다.
            TabKit은 아래 "시작할 때" 동작을 쓰지 않고, 복원된 탭에 그룹만 다시 지정합니다.
            "시작할 때" 동작을 쓰려면 Settings → Application에서 그 옵션을 끄세요.
        </div>
        <div class="form-line" [class.tk-disabled]="builtinRestore">
            <div class="header">
                <div class="title">시작할 때</div>
                <div class="description">Tabby를 켤 때 무엇을 열지 정합니다</div>
            </div>
            <select class="form-control" [(ngModel)]="cfg.startupAction" (ngModelChange)="save()" [disabled]="builtinRestore" [title]="help.startup[cfg.startupAction]">
                <option value="restore" [title]="help.startup.restore">마지막 세션 복원</option>
                <option value="open-groups" [title]="help.startup['open-groups']">지정한 그룹 열기</option>
                <option value="ask" [title]="help.startup.ask">물어보기</option>
                <option value="none" [title]="help.startup.none">아무것도 하지 않음</option>
            </select>
        </div>
        <div class="form-line tk-startup-groups" *ngIf="cfg.startupAction === 'open-groups'" [class.tk-disabled]="builtinRestore">
            <div class="header">
                <div class="title">시작할 때 열 그룹</div>
                <div class="description">켜진 그룹을 위에서부터 차례로 엽니다. ⠿를 잡고 끌어서 순서를 바꿉니다</div>
            </div>
            <div class="tk-list">
                <!-- 켜진 그룹: 끌어서 여는 순서를 바꾼다 -->
                <div cdkDropList class="tk-drop" (cdkDropListDropped)="dropStartup($event)" [cdkDropListDisabled]="builtinRestore">
                    <div class="d-flex align-items-center tk-row tk-drag-row" *ngFor="let g of enabledStartup(); let i = index" cdkDrag cdkDragLockAxis="y">
                        <span class="tk-handle" cdkDragHandle title="끌어서 순서 바꾸기">⠿</span>
                        <span class="tk-order">{{ i + 1 }}</span>
                        <toggle [ngModel]="true" (ngModelChange)="toggleStartupGroup(g)" [disabled]="builtinRestore"></toggle>
                        <span class="tk-dot" [style.background]="g.color"></span>
                        <span class="tk-grow">{{ g.name }}</span>
                    </div>
                </div>
                <!-- 꺼진 그룹 -->
                <div class="d-flex align-items-center tk-row tk-off-row" *ngFor="let g of disabledStartup()">
                    <span class="tk-handle tk-handle-off">⠿</span>
                    <span class="tk-order"></span>
                    <toggle [ngModel]="false" (ngModelChange)="toggleStartupGroup(g)" [disabled]="builtinRestore"></toggle>
                    <span class="tk-dot" [style.background]="g.color"></span>
                    <span class="tk-grow text-muted">{{ g.name }}</span>
                </div>
                <span *ngIf="!store.saved.length" class="text-muted">저장된 그룹이 없습니다</span>
            </div>
        </div>

        <h5 class="mt-4">작업 공간</h5>
        <div class="text-muted mb-2">
            열린 탭과 그룹 전체를 이름 붙여 저장해 둡니다. 이전 세션 기록과 달리 직접 지울 때까지 남습니다.
            저장은 툴바의 TabKit 버튼 → "지금 상태를 작업 공간으로 저장…" 또는 명령 팔레트에서, 여는 것은 같은 메뉴나 시작할 때 "물어보기"에서 합니다.
            열 때는 지금 탭 뒤에 더하고, 이미 열려 있는 그룹은 건너뜁니다.
        </div>
        <div *ngIf="!workspaces.list.length" class="text-muted mb-2">저장된 작업 공간이 없습니다.</div>
        <div class="d-flex align-items-center tk-row mb-1 tk-ws" *ngFor="let w of workspaces.list">
            <input class="form-control tk-name" [value]="w.name" (change)="workspaces.rename(w.id, $any($event.target).value)" title="이름 (바꾸면 바로 저장)">
            <span class="text-muted tk-grow tk-small">{{ workspaces.describe(w) }} · {{ w.savedAt | date:'yyyy-MM-dd HH:mm' }} 저장</span>
            <button class="btn btn-link btn-sm" (click)="workspaces.open(w.id)">열기</button>
            <button class="btn btn-link btn-sm" (click)="overwriteWorkspace(w.id)" title="지금 열린 탭과 그룹으로 바꿉니다">지금 상태로 덮어쓰기</button>
            <button class="btn btn-link btn-sm text-danger" (click)="removeWorkspace(w.id)">삭제</button>
        </div>
        <button class="btn btn-secondary btn-sm mt-1" (click)="workspaces.saveWithPrompt()" [disabled]="!app.tabs.length">지금 상태를 작업 공간으로 저장</button>

        <h5 class="mt-4">이전 세션 기록</h5>
        <div class="text-muted mb-2">
            종료할 때의 탭 상태를 최근 {{ historySize }}개까지 기록합니다. 같은 상태로 다시 종료하면 새로 쌓지 않고 시각만 갱신해 맨 위로 올립니다.
            여는 것은 툴바의 TabKit 버튼 → "이전 세션 열기" 또는 시작할 때 "물어보기"에서 합니다.
        </div>
        <div *ngIf="!history.length" class="text-muted">기록이 없습니다.</div>
        <div class="d-flex align-items-center tk-row mb-1" *ngFor="let h of history; let k = index">
            <span class="tk-mono">{{ h.savedAt | date:'yyyy-MM-dd HH:mm:ss' }}</span>
            <span class="text-muted tk-grow">{{ h.tabCount }}개 탭 · 그룹 {{ h.groupNames.join(', ') || '없음' }}</span>
            <button class="btn btn-link btn-sm text-danger" (click)="removeHistory(k)">제거</button>
        </div>
        <h5 class="mt-4">가져오기 · 내보내기</h5>
        <div class="text-muted mb-2">저장된 그룹(탭 그룹 탭의 목록)을 JSON으로 주고받습니다. 다른 PC로 옮기거나 백업할 때 씁니다. 비밀번호는 들어가지 않습니다. 직접 작성할 때는 탭마다 <code>{{ profileExample }}</code>만 적어도 됩니다.</div>
        <div class="d-flex tk-row mb-2">
            <button class="btn btn-secondary btn-sm" (click)="transfer.exportToFile()">파일로 내보내기</button>
            <button class="btn btn-secondary btn-sm" (click)="transfer.copyToClipboard()">클립보드로 복사</button>
            <button class="btn btn-secondary btn-sm" (click)="transfer.importFromFile()">파일에서 가져오기</button>
            <button class="btn btn-secondary btn-sm" (click)="transfer.importFromClipboard()">클립보드에서 가져오기</button>
            <button class="btn btn-secondary btn-sm" (click)="transfer.createFromProfileGroup()">프로필 그룹으로 만들기</button>
        </div>
    </div>

    <!-- ============================== 탭 그룹 ============================== -->
    <div *ngIf="section === 'groups'">
        <div class="form-line">
            <div class="header">
                <div class="title">종료 시 그룹 상태 저장</div>
                <div class="description">끌 때 열린 그룹의 현재 상태를 저장된 그룹에 반영합니다. 끄면 저장된 그룹은 직접 저장한 상태로 유지됩니다</div>
            </div>
            <toggle [(ngModel)]="cfg.saveGroupsOnExit" (ngModelChange)="save()"></toggle>
        </div>
        <div class="form-line">
            <div class="header">
                <div class="title">활성화할 때 연결</div>
                <div class="description">로컬 셸을 뺀 탭(SSH·Telnet·Serial·RDP, 관리자 권한 셸 등)은 대기 탭으로 열고, 그 탭을 처음 볼 때 연결·인증합니다</div>
            </div>
            <toggle [(ngModel)]="cfg.connectOnActivate" (ngModelChange)="save()"></toggle>
        </div>
        <div class="form-line">
            <div class="header">
                <div class="title">이름표로 그룹 이동</div>
                <div class="description">탭바의 그룹 이름표를 끌면 그룹 전체가 함께 이동합니다 (이름표 클릭은 접기/펼치기)</div>
            </div>
            <toggle [(ngModel)]="cfg.dragGroupByHead" (ngModelChange)="save()"></toggle>
        </div>

        <h5 class="mt-4">자동 그룹 배정</h5>
        <div class="form-line">
            <div class="header">
                <div class="title">규칙으로 새 탭을 그룹에 넣기</div>
                <div class="description">그룹 밖에서 새로 연 탭이 규칙에 맞으면 그 이름의 그룹에 넣습니다. 위에서부터 처음 맞는 규칙 하나만 씁니다. 그룹이 열려 있지 않으면 같은 이름의 저장된 그룹 색으로(없으면 새로) 만듭니다. 그룹 열기·세션 복원으로 열린 탭과 분할 pane을 끌어낸 탭에는 쓰지 않습니다</div>
            </div>
            <toggle [(ngModel)]="ag.enabled" (ngModelChange)="save()"></toggle>
        </div>
        <div [class.tk-disabled]="!ag.enabled">
            <div class="d-flex align-items-center tk-row mb-1 tk-rule" *ngFor="let r of ag.rules; let i = index">
                <toggle [(ngModel)]="r.enabled" (ngModelChange)="save()" title="이 규칙 사용"></toggle>
                <select class="form-control tk-field" [(ngModel)]="r.field" (ngModelChange)="save()" title="무엇을 볼지">
                    <option *ngFor="let f of autoFields" [ngValue]="f.value">{{ f.label }}</option>
                </select>
                <input class="form-control tk-grow tk-mono" [(ngModel)]="r.pattern" (change)="save()" [class.is-invalid]="!patternValid(r.pattern)" placeholder="정규식 예: ^10\.255\." title="정규식 (대소문자 무시). 일부만 맞아도 됩니다. 처음부터 맞추려면 ^, 끝까지는 $">
                <span class="tk-small">→</span>
                <input class="form-control tk-group-name" [(ngModel)]="r.group" (change)="save()" [attr.list]="'tk-group-names'" placeholder="그룹 이름">
                <span class="tk-small text-muted tk-match" [title]="ruleMatchTitle(r)">{{ ruleMatchText(r) }}</span>
                <button class="btn btn-link btn-sm" [disabled]="i === 0" (click)="moveRule(i, -1)" title="위로 (먼저 확인)">▲</button>
                <button class="btn btn-link btn-sm" [disabled]="i === ag.rules.length - 1" (click)="moveRule(i, 1)" title="아래로">▼</button>
                <button class="btn btn-link btn-sm text-danger" (click)="removeRule(i)" title="삭제">✕</button>
            </div>
            <datalist id="tk-group-names"><option *ngFor="let g of store.saved" [value]="g.name"></option></datalist>
            <button class="btn btn-secondary btn-sm mt-1" (click)="addRule()">규칙 추가</button>
            <div class="tk-small text-muted mt-1">오른쪽 숫자는 지금 열린 탭 중 그 규칙에 맞는 탭 수입니다 (규칙을 시험해 볼 때 쓰세요).</div>
        </div>

        <h5 class="mt-4">저장된 그룹</h5>
        <div class="text-muted mb-2">⠿를 끌어 순서를 바꿉니다. 목록 순서가 단축키 슬롯 1~9 순서입니다. 여는 것은 탭 우클릭 → TabKit → 저장된 그룹 열기, 툴바 버튼, 명령 팔레트에서 합니다. 단축키는 Settings → Hotkeys에서 "TabKit"으로 검색해 지정합니다. 이름·색 변경은 열려 있는 그룹에도 바로 적용됩니다.</div>
        <div *ngIf="!store.saved.length" class="text-muted">아직 저장된 그룹이 없습니다. 탭 우클릭 → TabKit → 새 그룹 만들기로 만드세요.</div>

        <div cdkDropList class="tk-drop" (cdkDropListDropped)="dropSaved($event)">
        <div class="card mb-2 tk-saved-card" *ngFor="let g of store.saved; let i = index; trackBy: trackById" cdkDrag cdkDragLockAxis="y">
            <div class="card-body p-2">
                <div class="d-flex align-items-center tk-row">
                    <span class="tk-handle" cdkDragHandle title="끌어서 순서 바꾸기 (순서 = 단축키 슬롯)">⠿</span>
                    <span class="tk-slot">{{ i < 9 ? i + 1 : '' }}</span>
                    <select class="form-control tk-color" [ngModel]="g.color" (ngModelChange)="setGroupColor(g, $event)" [style.border-left]="'6px solid ' + g.color">
                        <option *ngFor="let c of colors; let ci = index" [value]="c" [style.color]="c">● {{ colorNames[ci] }}</option>
                    </select>
                    <input class="form-control tk-name" [value]="g.name" (change)="renameGroup(g, $any($event.target).value)">
                    <button class="btn btn-link" [class.text-warning]="g.favorite" (click)="patch(g, { favorite: !g.favorite })" title="즐겨찾기">{{ g.favorite ? '★' : '☆' }}</button>
                    <span class="text-muted tk-small">{{ g.tabs.length }}개 탭{{ isOpen(g) ? ' · 열려 있음' : '' }}</span>
                    <button class="btn btn-link btn-sm" (click)="expanded[g.id] = !expanded[g.id]">{{ expanded[g.id] ? '접기' : '탭 편집' }}</button>
                    <button class="btn btn-link btn-sm" (click)="duplicate(g)">복제</button>
                    <button class="btn btn-link btn-sm text-danger" (click)="remove(g)">삭제</button>
                </div>
                <div *ngIf="expanded[g.id]" class="mt-2 tk-tabs">
                    <div class="d-flex align-items-center tk-row mb-1" *ngFor="let t of g.tabs; let j = index">
                        <span class="tk-swatch" [style.background]="t.token.tabColor || 'transparent'"></span>
                        <input class="form-control tk-tab-title" [value]="tabTitle(t)" (change)="renameTab(g, j, $any($event.target).value)" placeholder="(자동 제목)" title="탭 이름 (비우면 Tabby 자동 제목)">
                        <select class="form-control tk-tab-color" [ngModel]="t.token.tabColor || ''" (ngModelChange)="recolorTab(g, j, $event)" [style.color]="t.token.tabColor || null" title="탭 색">
                            <option value="" style="color: inherit">색 없음</option>
                            <option *ngFor="let c of colors; let ci = index" [value]="c" [style.color]="c">● {{ colorNames[ci] }}</option>
                            <option *ngIf="t.token.tabColor && !colors.includes(t.token.tabColor)" [value]="t.token.tabColor" [style.color]="t.token.tabColor">● 사용자 지정</option>
                        </select>
                        <span class="text-muted tk-small">{{ describe(t) }}</span>
                        <select class="form-control tk-connect" [ngModel]="t.connect" (ngModelChange)="patchTab(g, j, { connect: $event })" [disabled]="!needsConnect(t)" [title]="connectTitle(t)">
                            <option value="on-activate" [title]="help.connect['on-activate']">활성화할 때 연결</option>
                            <option value="immediate" [title]="help.connect.immediate">바로 열기</option>
                        </select>
                        <button class="btn btn-link btn-sm" [disabled]="j === 0" (click)="moveTab(g, j, -1)">▲</button>
                        <button class="btn btn-link btn-sm" [disabled]="j === g.tabs.length - 1" (click)="moveTab(g, j, 1)">▼</button>
                        <button class="btn btn-link btn-sm text-danger" (click)="removeTab(g, j)">빼기</button>
                    </div>
                </div>
            </div>
        </div>

        </div>

    </div>

    <!-- ============================== 툴바 ============================== -->
    <div *ngIf="section === 'toolbar'">
        <div class="text-muted mb-1">SSH·Telnet·Serial 탭 위쪽 툴바(마우스를 올리면 보이는 줄)에 표시되는 이름을 바꿉니다. 터미널 내용이나 연결에는 영향이 없습니다.</div>
        <div class="text-muted mb-3">툴바의 이름을 <b>우클릭 → 이름 바꾸기</b>로 그 자리에서 바로 바꿀 수도 있습니다. 이렇게 바꾼 이름이 가장 우선하고, 탭 상태가 저장되면(세션·그룹 저장) 다음 실행에도 유지됩니다. 저장하지 않으면 그 탭에서만 쓰입니다.</div>
        <div class="form-line">
            <div class="header">
                <div class="title">툴바 이름 바꾸기</div>
                <div class="description">끄면 우클릭으로 바꾼 이름까지 모두 Tabby 원래 이름(예: root@10.0.0.1:22)으로 돌아갑니다</div>
            </div>
            <toggle [(ngModel)]="tb.enabled" (ngModelChange)="saveToolbar()"></toggle>
        </div>

        <div [class.tk-disabled]="!tb.enabled">
            <h5 class="mt-3">기본 이름</h5>
            <div class="d-flex align-items-center tk-row mb-2">
                <select class="form-control tk-preset" [ngModel]="presetOf(tb.format)" (ngModelChange)="setPreset($event)" [disabled]="!tb.enabled">
                    <option *ngFor="let p of presets" [ngValue]="p.value">{{ p.label }}</option>
                    <option [ngValue]="customPreset">사용자 지정</option>
                </select>
                <input class="form-control tk-grow tk-mono" *ngIf="presetOf(tb.format) === customPreset" [(ngModel)]="tb.format" (ngModelChange)="previewToolbar()" (change)="saveToolbar()" [disabled]="!tb.enabled" [placeholder]="formatPlaceholder">
            </div>
            <div class="tk-small text-muted mb-1">
                쓸 수 있는 변수:
                <span *ngFor="let v of toolbarVars" class="me-2"><code>{{ v.token }}</code> {{ v.label }}</span>
            </div>
            <div class="tk-small mb-3" *ngIf="activePreview() as pv">현재 탭 미리보기: <b>{{ pv }}</b></div>

            <h5 class="mt-3">프로필별 이름</h5>
            <div class="text-muted tk-small mb-2">프로필마다 다른 이름을 쓸 수 있습니다. 기본 이름보다 우선하고, 변수도 쓸 수 있습니다.</div>
            <div class="d-flex align-items-center tk-row mb-1" *ngFor="let r of tb.profileNames; let i = index">
                <select class="form-control tk-profile" [(ngModel)]="r.profileId" (ngModelChange)="saveToolbar()" [disabled]="!tb.enabled">
                    <option *ngFor="let p of toolbarProfiles()" [ngValue]="p.id">{{ p.name }} ({{ p.type }})</option>
                </select>
                <input class="form-control tk-grow tk-mono" [(ngModel)]="r.name" (ngModelChange)="previewToolbar()" (change)="saveToolbar()" [disabled]="!tb.enabled" placeholder="툴바에 표시할 이름">
                <button class="btn btn-link btn-sm" (click)="removeProfileName(i)" [disabled]="!tb.enabled" title="삭제">✕</button>
            </div>
            <button class="btn btn-secondary btn-sm mt-1" (click)="addProfileName()" [disabled]="!tb.enabled || !toolbarProfiles().length">프로필 규칙 추가</button>
            <div class="tk-small text-muted mt-1" *ngIf="!toolbarProfiles().length">SSH·Telnet·Serial 프로필이 없습니다.</div>
        </div>

        <h5 class="mt-4">우클릭 → 복사</h5>
        <div class="text-muted tk-small mb-2">툴바의 이름을 우클릭하면 나오는 "복사"가 클립보드에 넣을 형식입니다. 위의 이름 바꾸기를 꺼도 쓸 수 있습니다. 변수는 이름과 같습니다.</div>
        <div class="d-flex align-items-center tk-row mb-2">
            <select class="form-control tk-preset" [ngModel]="copyPresetOf(tb.copyFormat)" (ngModelChange)="setCopyPreset($event)">
                <option *ngFor="let p of copyPresets" [ngValue]="p.value">{{ p.label }}</option>
                <option [ngValue]="customPreset">사용자 지정</option>
            </select>
            <input class="form-control tk-grow tk-mono" *ngIf="copyPresetOf(tb.copyFormat) === customPreset" [(ngModel)]="tb.copyFormat" (change)="saveToolbar()" [placeholder]="copyPlaceholder">
        </div>
        <div class="tk-small mb-3" *ngIf="activeCopyPreview() as cp">현재 탭 미리보기: <b class="tk-mono">{{ cp }}</b></div>
        <div class="text-muted tk-small mb-2">프로필별 복사 형식 (기본 형식보다 우선)</div>
        <div class="d-flex align-items-center tk-row mb-1" *ngFor="let r of tb.copyProfileFormats; let i = index">
            <select class="form-control tk-profile" [(ngModel)]="r.profileId" (ngModelChange)="saveToolbar()">
                <option *ngFor="let p of toolbarProfiles()" [ngValue]="p.id">{{ p.name }} ({{ p.type }})</option>
            </select>
            <input class="form-control tk-grow tk-mono" [(ngModel)]="r.name" (change)="saveToolbar()" [placeholder]="copyPlaceholder">
            <button class="btn btn-link btn-sm" (click)="removeCopyRule(i)" title="삭제">✕</button>
        </div>
        <button class="btn btn-secondary btn-sm mt-1" (click)="addCopyRule()" [disabled]="!toolbarProfiles().length">프로필 규칙 추가</button>

        <h5 class="mt-4">서버 정보</h5>
        <div class="d-flex align-items-center mb-2">
            <div class="me-auto">
                <div>툴바에 서버 정보 표시</div>
                <div class="text-muted tk-small">
                    SSH 서버에서 아래 명령을 돌려 결과를 툴바 이름 뒤에 작게 보입니다. 터미널에는 아무것도 입력하지 않고, 같은 연결에 별도 실행 채널을 열어 돌립니다.
                    지금 보고 있는 탭만 갱신합니다. 길면 한 줄로 줄이고, 툴바 폭을 넘으면 잘라 흐리게 보입니다. 전체 값은 마우스를 올리면 보입니다.
                </div>
            </div>
            <toggle [(ngModel)]="info.enabled" (ngModelChange)="saveToolbar()"></toggle>
        </div>
        <div [class.tk-disabled]="!info.enabled">
            <div class="d-flex align-items-center tk-row mb-2">
                <span>갱신 주기</span>
                <input type="number" min="3" class="form-control tk-num" [(ngModel)]="info.interval" (change)="saveToolbar()" title="초 (최소 3초)"><span class="text-muted">초</span>
                <span class="ms-3">명령 시간 제한</span>
                <input type="number" min="1" class="form-control tk-num" [(ngModel)]="info.timeout" (change)="saveToolbar()" title="명령 하나가 이 시간 안에 끝나지 않으면 멈춥니다 (서버에 timeout 명령이 있을 때)"><span class="text-muted">초</span>
            </div>
            <div class="d-flex align-items-center mb-2">
                <div class="me-auto">
                    <div>연결 유지 시간 표시</div>
                    <div class="text-muted tk-small">이 터미널이 연결된 뒤 지난 시간입니다. 다시 연결하면 새로 셉니다. 항목이 없어도 보입니다.</div>
                </div>
                <toggle [(ngModel)]="info.showUptime" (ngModelChange)="saveToolbar()"></toggle>
            </div>
            <div class="text-muted tk-small mb-2">
                연결이 끊기면 "연결 끊김"을, 연결은 살아 있는 것처럼 보여도 서버가 응답하지 않으면 "응답 없음"을 빨갛게 보이고 마지막 값은 흐리게 둡니다.
                같은 서버(사용자@호스트:포트)에 연결된 터미널이 여러 개여도 서버 정보 채널은 하나만 열어 결과를 함께 씁니다.
            </div>
            <div class="d-flex align-items-center tk-row mb-1 tk-info-row" *ngFor="let it of info.items; let i = index">
                <toggle [(ngModel)]="it.enabled" (ngModelChange)="saveToolbar()" title="이 항목 사용"></toggle>
                <input class="form-control tk-label-in" [(ngModel)]="it.label" (change)="saveToolbar()" placeholder="이름" title="툴바에 결과 앞에 붙는 짧은 이름">
                <input class="form-control tk-grow tk-mono" [(ngModel)]="it.command" (change)="saveToolbar()" placeholder="명령 예: uptime -p" title="서버의 /bin/sh에서 돌릴 명령. 파이프·따옴표 그대로 쓸 수 있습니다. 여러 줄 결과는 한 줄로 합칩니다">
                <select class="form-control tk-info-profile" [(ngModel)]="it.profileId" (ngModelChange)="saveToolbar()" title="이 명령을 돌릴 연결">
                    <option [ngValue]="''">모든 SSH 연결</option>
                    <option *ngFor="let p of sshProfiles()" [ngValue]="p.id">{{ p.name }}</option>
                </select>
                <button class="btn btn-link btn-sm" (click)="moveInfo(i, -1)" [disabled]="i === 0" title="위로">▲</button>
                <button class="btn btn-link btn-sm" (click)="moveInfo(i, 1)" [disabled]="i === info.items.length - 1" title="아래로">▼</button>
                <button class="btn btn-link btn-sm" (click)="removeInfo(i)" title="삭제">✕</button>
            </div>
            <div class="d-flex tk-row mt-1">
                <button class="btn btn-secondary btn-sm" (click)="addInfo()">항목 추가</button>
                <button class="btn btn-secondary btn-sm" (click)="addInfoExamples()" title="부하, 메모리, 디스크, 가동 시간 (리눅스 기준)">예시 넣기</button>
            </div>
            <div class="text-muted tk-small mt-1">명령은 서버에서 그대로 실행됩니다. 오래 걸리거나 서버 상태를 바꾸는 명령은 넣지 마세요.</div>
        </div>
    </div>
</div>
    `,
    styles: [`
        .tk-row { gap: 6px; flex-wrap: wrap }
        .tk-grow { flex: 1 1 auto }
        .tk-small { font-size: 12px }
        .tk-mono { font-family: monospace }
        .tk-slot { width: 18px; text-align: center; font-weight: bold; opacity: .7 }
        .tk-color { width: 120px }
        .tk-name { flex: 1 1 180px; min-width: 140px }
        .tk-connect { width: 170px }
        .tk-tabs { padding-left: 24px }
        .tk-preset { width: 240px }
        .tk-field { width: 150px }
        .tk-group-name { width: 160px }
        .tk-match { min-width: 70px }
        .tk-profile { width: 260px }
        .tk-num { width: 80px }
        .tk-label-in { width: 110px }
        .tk-info-profile { width: 200px }
        .tk-tab-title { flex: 1 1 200px }
        .tk-tab-color { width: 150px }
        .tk-swatch { width: 10px; height: 24px; border-radius: 2px; border: 1px solid rgba(128,128,128,.4) }
        .tk-dot { width: 10px; height: 10px; border-radius: 50% }
        .tk-list { display: flex; flex-direction: column; min-width: 320px }
        .tk-disabled { opacity: .55 }
        .tk-drop { display: flex; flex-direction: column }
        .tk-drag-row { padding: 3px 4px; border-radius: 4px; background: rgba(128,128,128,.08); margin-bottom: 3px }
        .tk-off-row { padding: 3px 4px }
        .tk-handle { cursor: grab; opacity: .7; width: 14px; text-align: center; user-select: none }
        .tk-handle-off { visibility: hidden }
        .tk-order { width: 16px; font-size: 12px; opacity: .7; text-align: right }
        .cdk-drag-preview.tk-drag-row { box-shadow: 0 4px 12px rgba(0,0,0,.35); background: var(--bs-body-bg, #222) }
        .cdk-drag-placeholder { opacity: .3 }
        .cdk-drag-preview.tk-saved-card { box-shadow: 0 6px 16px rgba(0,0,0,.4) }
        .cdk-drop-list-dragging .tk-saved-card:not(.cdk-drag-placeholder) { transition: transform 150ms ease }
        .cdk-drop-list-dragging .tk-drag-row:not(.cdk-drag-placeholder) { transition: transform 150ms ease }
    `],
})
export class TabKitSettingsComponent {
    section: 'general' | 'groups' | 'toolbar' = 'general'
    /** 선택지 설명. 선택 상자와 각 선택지에 마우스를 올리면 툴팁으로 보인다 */
    help = {
        startup: {
            restore: '지난번 종료할 때 열려 있던 탭과 그룹(이름·색·접힘)을 그대로 다시 엽니다.',
            'open-groups': '아래 "시작할 때 열 그룹"에서 켠 저장된 그룹을 위에서부터 차례로 엽니다.',
            ask: 'Tabby를 켤 때마다 마지막 세션 / 저장된 그룹 / 빈 상태 중에서 고르는 창을 띄웁니다.',
            none: 'TabKit은 아무 탭도 열지 않습니다. Tabby 기본 동작대로 시작합니다.',
        } as Record<string, string>,
        connect: {
            'on-activate': '그룹을 열 때는 연결하지 않고 대기 탭으로 둡니다. 그 탭을 처음 클릭해 볼 때 연결·인증합니다. 서버가 많은 그룹을 열 때 접속과 비밀번호 창이 한꺼번에 몰리지 않습니다.',
            immediate: '그룹을 열 때 이 탭도 바로 연결합니다.',
        } as Record<string, string>,
    }
    toolbarVars = TOOLBAR_VARIABLES.map(v => ({ ...v, token: '{' + v.key + '}' }))
    presets = TOOLBAR_PRESETS
    customPreset = '__custom__'
    /** 사용자 지정을 고른 뒤 아직 미리 정한 형식과 같은 값일 때도 입력칸을 보여 준다 */
    customEditing = false
    formatPlaceholder = '예: {name} - {host}'
    copyPresets = COPY_PRESETS
    autoFields = AUTO_GROUP_FIELDS
    copyCustomEditing = false
    copyPlaceholder = '예: {user}@{host}'
    colors = GROUP_COLORS
    colorNames = GROUP_COLOR_NAMES
    profileExample = '{"profile": "프로필 이름"}'
    expanded: Record<string, boolean> = {}
    history: SessionHistoryEntry[] = []
    historySize = 5

    constructor (
        public store: GroupStoreService,
        public actions: GroupActionsService,
        public transfer: GroupTransferService,
        private runtime: GroupRuntimeService,
        public app: AppService,
        private config: ConfigService,
        private sessionRestore: SessionRestoreService,
        private toolbarName: ToolbarNameService,
        private autoGroup: AutoGroupService,
        public workspaces: WorkspaceService,
    ) {
        this.history = this.sessionRestore.listHistory()
    }

    get cfg (): TabKitConfig {
        return this.config.store.tabkit
    }

    /** Tabby 기본 "Restore terminal tabs on app start"가 켜져 있으면 TabKit 시작 동작은 쓰지 않는다 */
    get builtinRestore (): boolean {
        return !!this.config.store.recoverTabs
    }

    // ------------------------------------------------------- 작업 공간

    async overwriteWorkspace (id: string): Promise<void> {
        const w = this.workspaces.find(id)
        const choice = await this.actions.choose(`작업 공간 "${w?.name}"을(를) 지금 상태로 덮어쓸까요?`, [
            { name: '취소', result: 'cancel' },
            { name: '덮어쓰기', description: `지금 열린 탭 ${this.app.tabs.length}개와 그룹으로 바꿉니다`, result: 'ok' },
        ])
        if (choice === 'ok') {
            await this.workspaces.overwrite(id)
        }
    }

    async removeWorkspace (id: string): Promise<void> {
        const w = this.workspaces.find(id)
        const choice = await this.actions.choose(`작업 공간 "${w?.name}"을(를) 삭제할까요?`, [
            { name: '취소', result: 'cancel' },
            { name: '삭제', description: '열려 있는 탭은 닫히지 않습니다', result: 'ok' },
        ])
        if (choice === 'ok') {
            await this.workspaces.remove(id)
        }
    }

    // ------------------------------------------------------- 자동 그룹 배정

    get ag (): AutoGroupConfig {
        return this.cfg.autoGroup
    }

    patternValid (pattern: string): boolean {
        return !pattern || !!compile(pattern)
    }

    addRule (): void {
        this.ag.rules = [...this.ag.rules, { enabled: true, field: 'host', pattern: '', group: this.store.saved[0]?.name ?? '' }]
        this.save()
    }

    removeRule (i: number): void {
        this.ag.rules = this.ag.rules.filter((_, j) => j !== i)
        this.save()
    }

    moveRule (i: number, d: number): void {
        const list = [...this.ag.rules]
        const [r] = list.splice(i, 1)
        list.splice(i + d, 0, r)
        this.ag.rules = list
        this.save()
    }

    private ruleMatches (r: AutoGroupRule): BaseTabComponent[] {
        return this.app.tabs.filter(t => this.autoGroup.matches({ ...r, enabled: true }, t))
    }

    ruleMatchText (r: AutoGroupRule): string {
        if (!this.patternValid(r.pattern)) {
            return '식 오류'
        }
        return r.pattern && r.group ? `맞는 탭 ${this.ruleMatches(r).length}개` : ''
    }

    ruleMatchTitle (r: AutoGroupRule): string {
        if (!this.patternValid(r.pattern)) {
            return '정규식이 올바르지 않습니다'
        }
        const names = this.ruleMatches(r).map(t => t.customTitle || t.title)
        return names.length ? '지금 열린 탭 중 맞는 탭: ' + names.join(', ') : '지금 열린 탭 중 맞는 탭이 없습니다'
    }

    // ------------------------------------------------------- 툴바

    get tb (): ToolbarConfig {
        return this.cfg.toolbar
    }

    presetOf (format: string): string {
        return !this.customEditing && this.presets.some(p => p.value === format) ? format : this.customPreset
    }

    setPreset (value: string): void {
        this.customEditing = value === this.customPreset
        if (!this.customEditing) {
            this.tb.format = value
        }
        this.saveToolbar()
    }

    /** 이름을 바꿀 수 있는 프로필 (툴바에 연결 정보가 표시되는 종류) */
    toolbarProfiles (): { id: string, name: string, type: string }[] {
        return (this.config.store.profiles ?? []).filter((p: any) => p.id && ['ssh', 'telnet', 'serial'].includes(p.type))
    }

    addProfileName (): void {
        const used = new Set(this.tb.profileNames.map(r => r.profileId))
        const first = this.toolbarProfiles().find(p => !used.has(p.id)) ?? this.toolbarProfiles()[0]
        this.tb.profileNames = [...this.tb.profileNames, { profileId: first.id, name: '' }]
        this.saveToolbar()
    }

    removeProfileName (i: number): void {
        this.tb.profileNames = this.tb.profileNames.filter((_, j) => j !== i)
        this.saveToolbar()
    }

    /** 설정 탭을 열기 직전에 쓰던 터미널 탭의 툴바에 표시될 이름 */
    activePreview (): string | null {
        const tabs = this.app.tabs.filter(t => typeof (t as any).getAllTabs === 'function')
        const top = tabs.find(t => t === this.app.activeTab) ?? tabs[0]
        if (!top) {
            return null
        }
        const terminal = (top as any).getFocusedTab?.() ?? (top as any).getAllTabs()[0]
        if (!terminal?.profile || !['ssh', 'telnet', 'serial'].includes(terminal.profile.type)) {
            return null
        }
        return this.toolbarName.nameFor(terminal, top) || '(Tabby 원래 이름)'
    }

    copyPresetOf (format: string): string {
        return !this.copyCustomEditing && this.copyPresets.some(p => p.value === format) ? format : this.customPreset
    }

    setCopyPreset (value: string): void {
        this.copyCustomEditing = value === this.customPreset
        if (!this.copyCustomEditing) {
            this.tb.copyFormat = value
        }
        this.saveToolbar()
    }

    addCopyRule (): void {
        const list = this.tb.copyProfileFormats ?? []
        const used = new Set(list.map(r => r.profileId))
        const first = this.toolbarProfiles().find(p => !used.has(p.id)) ?? this.toolbarProfiles()[0]
        this.tb.copyProfileFormats = [...list, { profileId: first.id, name: '' }]
        this.saveToolbar()
    }

    // ------------------------------------------------------- 서버 정보

    get info (): ServerInfoConfig {
        return this.tb.info
    }

    sshProfiles (): { id: string, name: string }[] {
        return this.toolbarProfiles().filter(p => p.type === 'ssh')
    }

    addInfo (): void {
        this.info.items = [...this.info.items, { enabled: true, label: '', command: '', profileId: '' }]
        this.saveToolbar()
    }

    addInfoExamples (): void {
        const have = new Set(this.info.items.map(i => i.command))
        this.info.items = [...this.info.items, ...SERVER_INFO_EXAMPLES.filter(e => !have.has(e.command)).map(e => ({ ...e }))]
        this.saveToolbar()
    }

    moveInfo (i: number, d: number): void {
        const list = [...this.info.items]
        const [x] = list.splice(i, 1)
        list.splice(i + d, 0, x)
        this.info.items = list
        this.saveToolbar()
    }

    removeInfo (i: number): void {
        this.info.items = this.info.items.filter((_, j) => j !== i)
        this.saveToolbar()
    }

    removeCopyRule (i: number): void {
        this.tb.copyProfileFormats = (this.tb.copyProfileFormats ?? []).filter((_, j) => j !== i)
        this.saveToolbar()
    }

    /** 지금 터미널 탭에서 우클릭 → 복사로 복사될 글자 */
    activeCopyPreview (): string | null {
        const tabs = this.app.tabs.filter(t => typeof (t as any).getAllTabs === 'function')
        const top = tabs.find(t => t === this.app.activeTab) ?? tabs[0]
        const terminal = top ? (top as any).getFocusedTab?.() ?? (top as any).getAllTabs()[0] : null
        if (!top || !terminal?.profile || !['ssh', 'telnet', 'serial'].includes(terminal.profile.type)) {
            return null
        }
        return this.toolbarName.copyTextFor(terminal, top) || null
    }

    previewToolbar (): void {
        this.toolbarName.queue()
    }

    saveToolbar (): void {
        this.config.save()
        this.toolbarName.queue()
    }

    /** 탭별 연결 방식 상자의 툴팁 */
    connectTitle (t: GroupTab): string {
        if (!this.needsConnect(t)) {
            return '로컬 셸 탭은 연결 과정이 없어 항상 바로 열립니다.'
        }
        const text = '연결 방식: ' + this.help.connect[t.connect]
        return this.cfg.connectOnActivate ? text : text + ' (지금은 위의 "활성화할 때 연결"이 꺼져 있어 모든 탭이 바로 열립니다)'
    }

    trackById (_: number, g: SavedGroup): string {
        return g.id
    }

    save (): void {
        this.config.save()
    }

    // ------------------------------------------------------- 시작할 때 열 그룹

    /** 켜진 그룹 (여는 순서대로) */
    enabledStartup (): SavedGroup[] {
        return (this.cfg.startupGroups ?? []).map(id => this.store.find(id)).filter(Boolean) as SavedGroup[]
    }

    disabledStartup (): SavedGroup[] {
        const ids = this.cfg.startupGroups ?? []
        return this.store.saved.filter(g => !ids.includes(g.id))
    }

    /** 끌어서 놓은 위치로 여는 순서를 바꾼다 */
    dropStartup (event: { previousIndex: number, currentIndex: number }): void {
        const list = this.enabledStartup().map(g => g.id)
        const [moved] = list.splice(event.previousIndex, 1)
        list.splice(event.currentIndex, 0, moved)
        this.cfg.startupGroups = list
        this.save()
    }

    isStartupGroup (g: SavedGroup): boolean {
        return (this.cfg.startupGroups ?? []).includes(g.id)
    }


    toggleStartupGroup (g: SavedGroup): void {
        const list = this.enabledStartup().map(x => x.id)
        this.cfg.startupGroups = list.includes(g.id) ? list.filter(x => x !== g.id) : [...list, g.id]
        this.save()
    }

    // ------------------------------------------------------------ 세션 기록

    removeHistory (k: number): void {
        this.sessionRestore.removeHistory(k)
        this.history = this.sessionRestore.listHistory()
    }

    // ------------------------------------------------------------ 저장된 그룹

    isOpen (g: SavedGroup): boolean {
        return !!this.openGroupFor(g)
    }

    /** 이 저장된 그룹이 지금 열려 있으면 그 열린 그룹 */
    private openGroupFor (g: SavedGroup) {
        return [...this.runtime.groups.values()].find(x => x.savedGroupId === g.id && this.runtime.groupMembers(x.instanceId).length > 0)
    }

    /** 열린 그룹의 탭이 저장된 그룹과 같은 구성일 때만 탭 단위로 적용한다 (순서가 어긋나면 엉뚱한 탭이 바뀌므로) */
    private openTabFor (g: SavedGroup, j: number): any {
        const open = this.openGroupFor(g)
        if (!open) {
            return null
        }
        const members = this.runtime.groupMembers(open.instanceId)
        return members.length === g.tabs.length ? members[j] : null
    }

    patch (g: SavedGroup, patch: Partial<SavedGroup>): void {
        this.store.update(g.id, patch)
    }

    setGroupColor (g: SavedGroup, color: string): void {
        this.store.update(g.id, { color })
        const open = this.openGroupFor(g)
        if (open) {
            this.runtime.recolor(open.instanceId, color)
        }
    }

    renameGroup (g: SavedGroup, name: string): void {
        name = name.trim()
        if (!name || name === g.name) {
            return
        }
        this.store.update(g.id, { name })
        const open = this.openGroupFor(g)
        if (open) {
            this.runtime.rename(open.instanceId, name)
        }
    }

    /** 끌어서 놓은 위치로 저장된 그룹 순서(= 단축키 슬롯)를 바꾼다 */
    dropSaved (event: { previousIndex: number, currentIndex: number }): void {
        if (event.previousIndex === event.currentIndex) {
            return
        }
        const list = [...this.store.saved]
        const [item] = list.splice(event.previousIndex, 1)
        list.splice(event.currentIndex, 0, item)
        this.store.replaceAll(list)
    }

    duplicate (g: SavedGroup): void {
        const copy: SavedGroup = JSON.parse(JSON.stringify(g))
        copy.id = uid()
        copy.name = `${g.name} 복사본`
        copy.createdAt = copy.updatedAt = new Date().toISOString()
        delete copy.lastUsedAt
        const list = [...this.store.saved]
        list.splice(list.indexOf(g) + 1, 0, copy)
        this.store.replaceAll(list)
    }

    async remove (g: SavedGroup): Promise<void> {
        await this.actions.confirmRemove(g)
    }

    tabTitle (t: GroupTab): string {
        return t.token.tabCustomTitle || ''
    }

    describe (t: GroupTab): string {
        const kinds = new Set<string>()
        const walk = (tok: any) => {
            if (tok?.profile) {
                kinds.add(`${tok.type.replace(/^app:|-tab$/g, '')}: ${tok.profile.name ?? ''}`)
            }
            ;(tok?.children ?? []).forEach(walk)
        }
        walk(t.token)
        const list = [...kinds]
        return list.length > 1 ? `분할 ${list.length}개 (${list.join(', ')})` : list[0] ?? t.token.type
    }

    needsConnect (t: GroupTab): boolean {
        return needsStandby(t.token)
    }

    private editTabs (g: SavedGroup, fn: (tabs: GroupTab[]) => GroupTab[]): void {
        const tabs = fn(JSON.parse(JSON.stringify(g.tabs)))
        const activeIndex = Math.min(g.activeIndex, Math.max(0, tabs.length - 1))
        this.store.update(g.id, { tabs, activeIndex })
    }

    /** 탭 색 (Tabby 탭 색과 같은 값. 그룹 색과는 따로 표시된다). 열려 있으면 그 탭에도 적용 */
    recolorTab (g: SavedGroup, j: number, color: string): void {
        const live = this.openTabFor(g, j)
        this.editTabs(g, tabs => {
            if (color) {
                tabs[j].token.tabColor = color
            } else {
                delete tabs[j].token.tabColor
            }
            return tabs
        })
        if (live) {
            live.color = color || null
            this.app.emitTabsChanged()
        }
    }

    /** 탭 이름. 비우면 Tabby 자동 제목. 열려 있으면 그 탭에도 적용 */
    renameTab (g: SavedGroup, j: number, title: string): void {
        title = title.trim()
        const live = this.openTabFor(g, j)
        this.editTabs(g, tabs => {
            tabs[j].token.tabCustomTitle = title
            return tabs
        })
        if (live) {
            live.customTitle = title
            this.app.emitTabsChanged()
        }
    }

    patchTab (g: SavedGroup, j: number, patch: Partial<GroupTab>): void {
        this.editTabs(g, tabs => {
            tabs[j] = { ...tabs[j], ...patch }
            return tabs
        })
    }

    moveTab (g: SavedGroup, j: number, delta: number): void {
        this.editTabs(g, tabs => {
            const [item] = tabs.splice(j, 1)
            tabs.splice(j + delta, 0, item)
            return tabs
        })
    }

    removeTab (g: SavedGroup, j: number): void {
        this.editTabs(g, tabs => tabs.filter((_, k) => k !== j))
    }
}
