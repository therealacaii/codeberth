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

[Build, test and contribute (EN)](build.md#english) · [Русский](build.md)

작업 트리는 Bun 워크스페이스를 사용하는 TypeScript 모노레포입니다. 기준 Bun 버전은 1.4.4입니다. Vite는 SolidJS 인터페이스를 빌드하고, electron-vite는 데스크톱 앱의 구성 요소를 빌드하며, electron-builder는 macOS 패키지와 DMG 이미지를 생성합니다. 데스크톱 배포판에 CLI가 포함되므로 사용자가 별도로 빌드할 필요는 없습니다.

<a name="compare-with-opencode"></a>

## OpenCode와의 차이점 확인 방법

기준 버전은 OpenCode `v2.5.0`(`e6b216fd824d02493c7696e0dd012ddead3e6135`)이며, 포크의 스냅샷은 `3683d553b8c7b7bc4db2b8238abfe1c35f9e3c9e`입니다. Codeberth의 공개 이력은 자체 커밋에서 시작하므로 두 트리를 비교합니다.

```sh
git fetch --no-tags https://github.com/anomalyco/opencode.git refs/tags/v2.5.0
base=$(git rev-parse 'FETCH_HEAD^{commit}')
fork=3683d553b8c7b7bc4db2b8238abfe1c35f9e3c9e
git diff --shortstat "$base" "$fork"
git diff --name-status "$base" "$fork"
git diff "$base" "$fork" -- packages/cli packages/core packages/protocol packages/server
```

[CLI](../packages/cli/script/build.ts) · [Desktop](../packages/desktop/electron-builder.config.ts) · [Quota GUI](../script/quota-gui-staging/README.md) · [Tests](build.md#tests)

[Codeberth 개요로 돌아가기](readme/README.ko.md)
