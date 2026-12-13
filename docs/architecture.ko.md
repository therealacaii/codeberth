# Codeberth의 구조

앱 창과 작업 실행은 분리되어 있습니다. 인터페이스는 세션을 표시하고 명령을 보내며, 로컬 서비스는 기록을 저장하고 모델과 도구를 호출합니다. 따라서 두 패널을 열어도 각 패널의 초안은 독립적으로 유지되며, 두 패널이 같은 서비스를 사용할 수 있습니다.

| 계층 | 담당 기능 | 작업 트리 내 위치 |
|---|---|---|
| 데스크톱 셸 | Electron 창, macOS 및 Finder 연동, 서비스 시작 및 연결, 앱 패키징 | `packages/desktop` |
| 인터페이스 | 프로젝트, 탐색, 메시지 편집기, 다중 세션 레이아웃, 설정 및 현지화 | `packages/app` |
| 타임라인 및 컴포넌트 | 메시지, 도구 실행 결과, 조작 요소 및 테마 | `packages/session-ui`, `packages/ui` |
| 창 도구 | 사이드 채팅, 브라우저, 파일, 터미널, Git 리뷰, 컨텍스트, 목표, 시뮬레이터 및 업데이트 | `packages/gui-plugins` |
| 클라이언트 및 API | 스키마, 프로토콜, HTTP API, 클라이언트 요청 및 인터페이스 갱신용 이벤트 | `packages/schema`, `packages/protocol`, `packages/server`, `packages/client` |
| 실행 계층 | 세션, 모델, 권한, MCP, 도구, 메시지 대기열 및 SQLite 마이그레이션 | `packages/core`, `packages/ai`, `packages/codemode` |
| CLI | 앱과 함께 제공되며 서비스를 시작하는 데 사용할 수 있는 실행 파일 | `packages/cli` |

## 메시지 전송부터 결과 확인까지

1. 사용자가 모델을 선택하고 특정 패널에서 메시지를 보냅니다. 다른 패널의 초안은 그대로 유지됩니다.
2. 클라이언트는 세션 식별자와 함께 요청을 서비스에 전달합니다. 서비스는 요청을 대기열에 넣고 상태를 저장합니다.
3. 코어는 작업에 맞는 모델과 지침, 사용이 허용된 도구를 선택합니다. 수동으로 관리하는 메모리는 설정에 따라 반영됩니다.
4. 서비스 이벤트에 따라 타임라인이 갱신됩니다. 결과에서 파일, 검사 결과 또는 작업 복사본 개요로 이동할 수 있으며, 인용한 부분에 관한 질문은 사이드 채팅에서 별도로 할 수 있습니다.

## 데이터가 저장되는 위치

세션과 관리되는 메모리는 서비스에 속합니다. 첨부 파일은 데이터베이스 레코드 및 파일 저장소와 연결됩니다. 프로젝트 규칙은 저장소 자체에 저장됩니다. Codeberth 셸에는 자체 인터페이스 프로필이 있으며, 호환되는 공유 OpenCode 서비스에 연결하면 해당 서비스의 기록을 볼 수 있습니다. 기록이 로컬에 저장된다고 해서 모델이 오프라인으로 결과를 생성하는 것은 아닙니다. 요청 처리 방식은 선택한 모델 제공업체에 따라 달라집니다.

## 빌드 및 검사

작업 트리는 Bun 워크스페이스를 사용하는 TypeScript 모노레포입니다. 기준 Bun 버전은 1.4.4입니다. Vite는 SolidJS 인터페이스를 빌드하고, electron-vite는 데스크톱 앱의 구성 요소를 빌드하며, electron-builder는 macOS 패키지와 DMG 이미지를 생성합니다. 데스크톱 배포판에 CLI가 포함되므로 사용자가 별도로 빌드할 필요는 없습니다.

<a name="compare-with-opencode"></a>

## OpenCode와의 차이점 확인 방법

기준 버전은 OpenCode `v2.5.0`(`e6b216fd824d02493c7696e0dd012ddead3e6135`)이며, 포크의 스냅샷은 `1d3c5c7a5883dcb66238f23be636a6bc8253f95a`입니다. Codeberth의 공개 이력은 자체 커밋에서 시작하므로 두 트리를 비교합니다.

```sh
git fetch --no-tags https://github.com/anomalyco/opencode.git refs/tags/v2.5.0
base=$(git rev-parse 'FETCH_HEAD^{commit}')
fork=1d3c5c7a5883dcb66238f23be636a6bc8253f95a # или HEAD для текущего среза
git diff --shortstat "$base" "$fork"
git diff --name-status "$base" "$fork"
git diff "$base" "$fork" -- packages/cli packages/core packages/protocol packages/server
```

| 영역 | 파일 수 | 우선 검토할 항목 |
|---|---:|---|
| `packages/app` | 149 | 탐색, 세션 레이아웃, 편집기 및 설정 |
| `packages/gui-plugins` | 60 | 사이드 채팅, Git 리뷰, 시뮬레이터 및 알림 |
| `packages/desktop` | 44 | 가져오기, 앱 프로필, 서비스 시작 및 패키징 |
| `packages/core` | 23 | 메모리, 지침, 세션 및 제공업체 |
| `packages/client`, `packages/protocol`, `packages/schema`, `packages/server` | 22 | HTTP 계약, 핸들러, 오류 스키마 및 생성된 클라이언트 |
| `packages/session-ui`, `packages/ui` | 20 | 타임라인, 컴포넌트 및 테마 |
| `packages/cli`, `packages/plugin`, `packages/util` | 3 | 시뮬레이터 도우미, 플러그인 계약 및 버전 형식 |
| `packages/` 외부 | 87 | 문서, 이미지, 빌드 설정 및 삭제된 업스트림 워크플로 |

**CLI.** Codeberth는 OpenCode 모노레포의 포크입니다. Codeberth의 [CLI 빌드 스크립트](../packages/cli/script/build.ts)는 앱과 동일한 트리에서 바이너리를 빌드합니다. Electron은 `opencode-cli`와 `opencode-cli.version`을 [앱 리소스](../packages/desktop/electron-builder.config.ts)에 포함합니다. 이 스냅샷에서 `packages/cli/src`는 업스트림과 동일합니다. `packages/cli`에서 유일하게 다른 부분은 [시뮬레이터용 보조 플러그인](../packages/cli/script/preview-simulator-agent/index.ts)입니다. 빌드된 서비스에는 코어와 서버의 변경 사항이 포함되므로, 배포할 때 이미 빌드된 바이너리에 패치를 적용하거나 설치된 OpenCode를 래퍼로 감쌀 필요가 없습니다.

**테스트.** 비교 결과 `*.test.*` / `*.spec.*` 파일은 10개 추가되었고, 42개 변경되었으며, 1개 삭제되었습니다. 이는 파일 수 통계이며, 테스트 커버리지 비율은 공개되지 않았습니다. 예: [채팅을 나란히 열기 및 초안 복원](../packages/app/e2e/regression/new-navigation.spec.ts), [사이드 질문 격리](../packages/app/e2e/regression/btw-sidebar.spec.ts), [제공업체 오류 발생 후 계속 진행](../packages/app/e2e/regression/timeline-stream.spec.ts), [구분선 컴포넌트 테스트](../packages/app/component-tests/resize-handle.spec.ts), [프로젝트 메모리](../packages/core/test/personal-memory.test.ts), [채팅 가져오기](../packages/desktop/src/main/files/chat-import.test.ts), [업데이트 확인](../packages/gui-plugins/src/updater/codeberth.test.ts).

**린터, 타입 검사 및 CI.** 저장소 루트에서 `bun install --frozen-lockfile`을 실행한 뒤 `bun run check`(Oxlint, ast-grep 및 Turbo를 통한 패키지 타입 검사 포함)와 변경된 GUI TypeScript 파일을 검사하는 `bun run lint:changed "$base"`를 실행합니다. 단위 테스트는 패키지 디렉터리에서 실행합니다. 예를 들어 `cd packages/core && bun test test/personal-memory.test.ts`를 사용합니다. 공개 저장소에는 GitHub Actions가 설정되어 있지 않습니다. Husky가 설치되어 있으면 [pre-push 훅](../.husky/pre-push)이 변경된 파일을 대상으로 린터를 실행하고 전체 검사도 수행합니다. 릴리스 빌드와 별도 프로필에서의 DMG 실행 검증은 로컬에서 수행합니다. 업스트림 테스트 전체의 실행 결과는 공개되지 않았습니다.

[Codeberth 개요로 돌아가기](readme/README.ko.md)
