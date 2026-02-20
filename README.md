# GitHub TODO for Obsidian

GitHub Projects v2를 백엔드로 사용하는 Obsidian TODO 플러그인입니다.

## 기능

- **GitHub Projects v2 연동**: TODO 항목이 GitHub Project에 draft issue로 저장됩니다
- **필드 지원**: 제목, 상태(Todo/In Progress/Done), 우선순위(High/Medium/Low), 마감일
- **자동 필드 생성**: 플러그인 최초 실행 시 필요한 Project 필드를 자동으로 생성합니다
- **아카이브**: 완료 후 일정 기간이 지난 항목을 Obsidian 월별 노트로 자동 이동
- **Daily Note 연동**: 오늘 마감/진행 중인 TODO를 Daily Note에 자동 삽입, 체크박스 체크 시 GitHub 상태 동기화

## 사전 준비

### 1. GitHub Personal Access Token 발급

1. [github.com/settings/tokens](https://github.com/settings/tokens) 접속
2. **Generate new token (classic)** 클릭
3. 스코프에서 **`project`** 체크
4. 토큰 생성 후 복사해두기

> **Fine-grained PAT은 지원하지 않습니다.** GitHub Projects v2 쓰기 권한이 Fine-grained PAT에는 제공되지 않으므로 반드시 Classic PAT을 사용하세요.

### 2. GitHub Project 생성

1. GitHub에서 새 Project (v2) 생성
2. 프로젝트 URL에서 번호 확인
   - 예: `github.com/users/your-name/projects/1` → 번호: **1**

### 3. GitHub Project 필드 설정

플러그인 최초 연결 시 필요한 필드(Status, Priority, Due Date, Completed At)를 자동으로 생성합니다.

**Due Date 필수 입력 설정** (선택):

1. GitHub Project 페이지 접속
2. 오른쪽 상단 **⋯ → Settings** 클릭
3. 왼쪽 사이드바 **Fields** 클릭
4. **Due Date** 필드 클릭
5. **Required field** 토글 활성화 → **Save**

> 이 설정은 GitHub Projects UI에서만 강제됩니다. 플러그인에서도 Due Date 미입력 시 저장이 차단됩니다.

## 설치

### 직접 설치 (권장)

```bash
# 저장소 클론 후 빌드
git clone https://github.com/your-name/obsidian-github-todo
cd obsidian-github-todo
npm install
npm run build
```

빌드 후 `dist/` 폴더의 3개 파일을 vault 플러그인 폴더에 복사:

```
<vault>/.obsidian/plugins/github-todo/
├── main.js
├── manifest.json
└── styles.css
```

Obsidian 재시작 → **Settings → Community Plugins → GitHub TODO 활성화**

### BRAT으로 설치 (자동 업데이트)

1. [BRAT 플러그인](https://github.com/TfTHacker/obsidian42-brat) 설치
2. BRAT 설정 → **Add Beta Plugin** → 이 저장소 URL 입력
3. BRAT이 자동으로 설치 및 업데이트를 관리합니다

## 설정

**Settings → GitHub TODO** 에서 아래 항목을 설정합니다.

| 항목 | 설명 |
|------|------|
| Personal Access Token | GitHub PAT (`project` 스코프) |
| GitHub Owner | GitHub 사용자명 또는 org 이름 |
| Owner Type | User / Organization |
| Project Number | GitHub Project URL의 번호 |

설정 후 **Test Connection** 버튼으로 연결을 확인합니다. 최초 연결 시 필요한 Project 필드(Status, Priority, Due Date, Completed At)를 자동 생성합니다.

### 패널 설정

| 항목 | 기본값 | 설명 |
|------|--------|------|
| Auto Sync Interval (minutes) | `5` | TODO 패널을 주기적으로 자동 새로고침. `0`으로 설정하면 비활성화 |

패널이 열려 있는 동안 설정한 주기마다 GitHub에서 최신 데이터를 가져옵니다. 패널을 닫으면 타이머가 자동으로 정지됩니다. 자동 동기화 시 Daily Note 체크박스 동기화에도 최신 데이터가 반영됩니다.

### 아카이브 설정

| 항목 | 기본값 | 설명 |
|------|--------|------|
| Archive Folder | `Todo Archive` | 월별 아카이브 파일이 저장될 폴더 |
| Auto Archive on Startup | Off | Obsidian 시작 시 자동 아카이브 실행 |
| Archive After (days) | 30 | 완료 후 몇 일 뒤에 아카이브할지 |
| Delete Archive Entries After (days) | 365 | 아카이브 항목을 완전 삭제할 기간 |

### Daily Note 설정

| 항목 | 기본값 | 설명 |
|------|--------|------|
| Enable Daily Note Integration | Off | Daily Note 연동 활성화 |
| Daily Note Date Format | `YYYY-MM-DD` | Daily Note 파일명의 날짜 형식 |
| Daily Note Folder | (루트) | Daily Note가 저장된 폴더 |
| Section Header | `## GitHub TODOs` | Daily Note에 삽입될 섹션 헤더 |

## 사용법

### 사이드 패널

왼쪽 리본의 **체크박스 아이콘**을 클릭하거나 커맨드 팔레트에서 **Open GitHub TODO Panel**을 실행합니다.

```
┌─────────────────────────────┐
│ GitHub TODO          [+] [↻]│
├─────────────────────────────┤
│ [All Status ▼] [All ▼] [⏰] │
├─────────────────────────────┤
│ ○ 오늘 마감 태스크           │
│   🔴 High  📅 2026-02-20    │
│                        ✏ 🗑 │
├─────────────────────────────┤
│ ◐ 진행 중인 태스크            │
│   🟡 Medium                 │
└─────────────────────────────┘
```

- **상태 아이콘 클릭**: Todo → In Progress → Done 순환
- **✏ 버튼**: 편집 모달 열기
- **🗑 버튼**: 삭제 (확인 후)
- **마감일 빨간색**: 오늘 기준 초과

### 커맨드

| 커맨드 | 설명 |
|--------|------|
| Open GitHub TODO Panel | 사이드 패널 열기 |
| Create new GitHub TODO | 새 TODO 생성 모달 |
| Archive completed GitHub TODOs | 수동 아카이브 실행 |
| Inject GitHub TODOs into today's Daily Note | 오늘 Daily Note에 수동 삽입 |

### Daily Note 연동

Daily Note를 열면 오늘 마감이거나 진행 중인 TODO가 자동으로 삽입됩니다:

```markdown
## GitHub TODOs
%% gh-todo-section:2026-02-20 ids:PVTI_abc123,PVTI_def456,PVTI_ghi789 %%

- [ ] 오늘 마감 태스크
- [ ] 진행 중인 태스크
- [ ] 마감 초과 태스크 ⚠️

%% gh-todo-end %%
```

`%% ... %%` 줄은 Obsidian Reading 모드에서 완전히 숨겨집니다. 체크박스 동기화에 필요한 메타데이터를 보관합니다.

Daily Note에서 체크박스를 체크하면 GitHub Project의 상태가 **Done**으로 자동 업데이트됩니다. 체크 해제 시 **In Progress**로 복귀합니다.

### 아카이브

완료 후 설정한 기간(기본 30일)이 지난 항목은 월별 아카이브 파일로 이동합니다:

**`Todo Archive/2026-01.md`**
```markdown
# Todo Archive - 2026년 1월

- [x] 완료된 태스크 · [[2026-01-15]] <!--completed:2026-01-15 priority:High-->
- [x] 다른 완료 항목 · [[2026-01-28]] <!--completed:2026-01-28 due:2026-01-31 priority:Medium-->
```

- Daily Note 연동이 켜져 있으면 완료일 Daily Note 위키링크(`[[YYYY-MM-DD]]`)가 포함됩니다
- 설정한 기간(기본 365일) 이후에는 아카이브 파일에서도 완전 삭제됩니다

## 개발

```bash
npm install       # 의존성 설치
npm run dev       # 개발 모드 (파일 변경 감지)
npm run build     # 프로덕션 빌드 → dist/
```

빌드 결과물은 `dist/` 폴더에 생성됩니다:
```
dist/
├── main.js        # 번들된 플러그인
├── manifest.json
└── styles.css
```

## 라이선스

MIT
