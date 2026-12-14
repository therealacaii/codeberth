<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="../images/codeberth-wordmark.svg">
    <source media="(prefers-color-scheme: dark)" srcset="../images/codeberth-wordmark-dark.gif">
    <img src="../images/codeberth-wordmark-light.gif" width="254" alt="Codeberth">
  </picture>
</p>

Codeberth는 OpenCode Desktop의 독립 포크입니다. 두 채팅에 초안을 따로 두고 AI와 작업하면서 진행을 멈추지 않고 옆에서 질문하세요.

사용량 한도에 도달하면 호환되는 모델이 이어서 작업할 수 있습니다. 전환 순서, 대기 시간, 초기화 카드 사용 권한을 미리 정하세요.

**[다운로드 · macOS · Apple Silicon (arm64) · DMG](https://github.com/therealacaii/codeberth/releases/download/2.5.0-codeberth.21/Codeberth-2.5.0-21-arm64.dmg)** · [Codeberth 2.5.0 (21)](https://github.com/therealacaii/codeberth/releases/tag/2.5.0-codeberth.21) · [SHA-256](https://github.com/therealacaii/codeberth/releases/download/2.5.0-codeberth.21/SHA256SUMS) · **[설치 및 첫 실행](#start)**

[Русский](../../README.md) · [English](README.en.md) · 한국어 · [모든 언어](README.md)

<picture>
  <source media="(prefers-reduced-motion: no-preference)" srcset="../images/split.gif">
  <img src="../images/split.png" alt="하나의 창에 나란히 열린, 메시지 수신 대상과 초안이 서로 다른 두 Codeberth 세션">
</picture>

[구독 및 한도](#limits) · [채팅 폴더](#folders) · [기능](#features) · [설치 및 첫 실행](#start) · [문서](#docs)

한 세션에서는 검색 기능을 수정하고, 다른 세션에서는 라우트를 점검합니다. 두 세션을 나란히 열어 각각의 초안을 남겨 두고, 현재 세션을 벗어나지 않고도 옆 작업의 PR을 확인할 수 있습니다.

<picture>
  <source media="(prefers-reduced-motion: no-preference)" srcset="../images/side-chat.gif">
  <img src="../images/side-chat.png" alt="‘아틀라스’ 프로젝트의 기본 작업 옆에 열린, 빈 검색어에 관한 추가 질문">
</picture>

`/btw` · `+` / `⌘U` · 20 MB — 파일을 첨부하거나 네트워크 오류 후 재시도하거나 별도 채팅에서 이어가세요. 초안은 옆 채팅에 남습니다.

<a name="limits"></a>

## 구독 및 한도

답변 시작 전에 한도 때문에 거절된 경우에만 적용됩니다. 대기 시간이 알려져 있어야 합니다(기본 최대 15분). 카드는 Codex와 GLM에서만 계정당 24시간에 한 장까지 사용하며, 실제 사용은 모의 환경에서만 검증했습니다.

<picture>
  <source media="(prefers-reduced-motion: no-preference)" srcset="../images/subscription-strategies.gif">
  <img width="545" src="../images/subscription-strategies.png" alt="모든 프로젝트에 균형 전략을 적용하고 초기화를 꺼 둔 상태입니다. 사용할 수 없거나 허용되지 않은 작업은 건너뜁니다.">
</picture>

- **절약**: 무료 모델 → 다른 구독 → 대기 → 초기화
- **균형**: 다른 구독 → 무료 모델 → 초기화 → 대기
- **연속**: 초기화 → 다른 구독 → 무료 모델 → 대기
- **수동**: 무료 모델 / 다른 구독 / 대기 / 초기화
- **사용자 지정**: ↕ 대기 → 다른 구독 → 무료 모델 → 초기화

기본값은 균형입니다. 각 전략에서 카드 사용은 기본적으로 꺼져 있습니다. 직접 선택하거나 취소할 수 있습니다. 자동 사용 시 한 장을 남깁니다. 전환하면 문맥이 전송되고 비용이 발생할 수 있습니다. API 요금 추정치는 청구액이 아닙니다.

앱, 프로젝트, 폴더 또는 채팅별로 전략을 선택하세요. 폴더에서는 자동 초기화를 허용하지 않습니다. 다음 요청은 기본 모델에서 다시 시작합니다.

[Quota GUI · English](../subscriptions.en.md#providers) · [Русский](../subscriptions.md#providers)

<a name="quota"></a>

### 한도 및 사용량 예시

Codex의 5시간 한도는 0%, 주간 한도는 58% 남았습니다.

<img width="455" src="../images/quota-limits.png" alt="Codex의 5시간 한도는 0%, 주간 한도는 58% 남았습니다.">

7일간의 일별 토큰 사용량입니다. 노란색 선은 캐시 적중률입니다.

![7일간의 일별 토큰 사용량입니다. 노란색 선은 캐시 적중률입니다.](../images/quota-usage.png)

<details>
<summary>OpenAI와 Anthropic의 남은 한도 비교.</summary>

![OpenAI와 Anthropic의 남은 한도 비교.](../images/quota-overview.png)

제공업체별 사용량과 노란색 선으로 표시한 API 요금 기준 예상 비용입니다.

![제공업체별 사용량과 노란색 선으로 표시한 API 요금 기준 예상 비용입니다.](../images/quota-models.png)

</details>

Atlas는 두 번 초기화할 수 있습니다. 확인하지 않고 닫으면 횟수는 줄지 않습니다.

<img width="510" src="../images/quota-reset.png" alt="Atlas는 두 번 초기화할 수 있습니다. 확인하지 않고 닫으면 횟수는 줄지 않습니다.">

<a name="folders"></a>

## 채팅 폴더

파일 이동이나 기록 병합 없이 채팅을 정리하세요. 필요하면 지침, 목표, 메모, 링크를 공유하세요. 모델과 에이전트는 새 채팅에만 적용되며 전략은 채팅별로 바꿀 수 있습니다.

<picture>
  <source media="(prefers-reduced-motion: no-preference)" srcset="../images/chat-folders.gif" width="760">
  <img width="295" src="../images/chat-folders.png" alt="문서 폴더를 만들고 인터페이스 폴더에서 검색 가이드 채팅을 옮긴 다음 새 폴더에 절약 전략을 설정합니다.">
</picture>

[English](../guide.en.md#folders) · [Русский](../guide.md#folders)

## Codeberth 2.5.0 (21)

제공업체가 공개한 사용 한도와 초기화 시간을 확인하세요. 채팅마다 브라우저가 독립적으로 유지되며 채팅에서 스크린샷을 확대할 수 있습니다. 인터페이스는 14개 언어를 지원합니다.

`/btw` · 채팅 폴더 · 구독 및 한도 · Quota GUI

창 복구를 개선하고 러시아어와 영어 문구를 다듬었습니다. [릴리스](https://github.com/therealacaii/codeberth/releases)

<a name="start"></a>

## 설치 및 첫 실행

Developer ID 서명과 Apple 공증이 없습니다. 클라우드 서비스에는 계정, 키, 비용이 필요할 수 있습니다. GitHub는 필요 없습니다. 기록은 로컬에 저장됩니다. 클라우드에는 요청과 문맥이 전송됩니다. 권한 설정에 따라 승인이 필요할 수 있습니다.

디스크 이미지를 열고 Codeberth를 ‘응용 프로그램’ 폴더로 드래그하세요. 디스크 이미지를 추출한 뒤 ‘응용 프로그램’ 폴더에서 앱을 실행하세요. 프로젝트 폴더를 열고 사용 가능한 제공업체와 모델을 선택하세요. 빈 채팅으로 시작하거나 기존 대화를 가져올 수 있습니다.

> 이 폴더의 내용과 어떤 파일부터 보면 좋을지 설명해 줘. 아무것도 바꾸지 마.

[설치 및 첫 실행](../guide.ko.md)

## OpenCode와 비교해 달라진 점 [v2.5.0](https://github.com/anomalyco/opencode/tree/v2.5.0)

| 이런 상황에서 | Codeberth가 추가한 기능 |
|---|---|
| 두 작업을 동시에 진행할 때 | 모든 기능을 갖춘 세션을 나란히 열 수 있습니다. 각 세션에 편집기, 메시지 수신 대상, 사이드 탭이 따로 있으며, 패널 너비와 초안도 저장됩니다. |
| 답변의 세부 내용이 궁금하지만 이미 본 질문을 작성해 둔 경우 | 선택한 인용문을 바탕으로 사이드 대화를 열 수 있습니다. 대화 전체를 옮기지 않고 필요한 부분 하나만 골라 기본 초안에 넣을 수 있습니다. |
| 옆 작업의 pull request가 준비된 경우 | 세션 목록의 해당 항목에서 바로 PR 카드를 열 수 있습니다. 활성 채팅을 바꾸지 않고 상태와 링크를 확인할 수 있습니다. |
| 다른 도구에서 옮겨 오는 경우 | 가져오기 마법사가 여러 출처에서 선택한 채팅을 한 프로젝트로 모아 줍니다. 규칙과 메모는 미리보기를 확인한 뒤 별도로 가져올 수 있습니다. |
| 여러 모델이 프로젝트 규칙을 알아야 할 때 | 지침 파일 편집기와 개인 및 프로젝트 범위로 나뉜 관리형 메모리를 제공합니다. 무엇을 저장하고 모델에 전달할지 직접 선택할 수 있습니다. |
| 에이전트와 함께 iOS 앱을 점검할 때 | 실험용 시뮬레이터 패널에서 대화 옆에 실시간 화면을 띄울 수 있습니다. 에이전트에 제어권을 넘기려면 별도로 조작해야 합니다. |

모델 선택, 도구 실행, 권한, MCP는 OpenCode에서 제공합니다. 이 포크는 공유 로컬 기록과의 호환성을 유지하며, 주요 변경 사항은 작업 창, 데이터 가져오기, 컨텍스트 관리에 집중되어 있습니다.

PR 상태만으로는 GitHub 자동 검사를 통과했는지 알 수 없습니다.

개인 및 프로젝트 메모리에 필요한 실험적 설정: `personal_memory` ([English](../guide.en.md#import) · [Русский](../guide.md#перенос-данных))

<a name="docs"></a>

## 문서

| 하려는 작업 | 참고할 문서 |
|---|---|
| 앱을 설치하거나 업데이트하고 사용을 시작하기 | [설치 및 첫 실행](../guide.ko.md) |
| 작업 창의 도구 살펴보기 | [기능](#features) · [갤러리](#gallery) |
| 대화, 규칙, 메모 가져오기 | [가져오기 및 메모리](../guide.ko.md#import) |
| 기록, 설정, 도구가 어디에 있는지 알아보기 | [아키텍처, 기술 스택 및 프로젝트 구조](../architecture.ko.md) |

[GitHub Issues · Codeberth](https://github.com/therealacaii/codeberth/issues/new/choose) · [Build (EN)](../build.md#english) · [Сборка (RU)](../build.md)

## 코드 리뷰

CLI는 이 포크의 소스에서 빌드해 앱에 포함합니다. 공개 저장소에는 Codeberth용 GitHub Actions가 없으며, 린터와 타입 검사, 일부 테스트는 로컬에서 실행합니다. 테스트 커버리지 비율은 공개되지 않았습니다.

[변경 사항 목록, 비교 명령어 및 테스트 링크](../architecture.ko.md#compare-with-opencode)

<a name="features"></a>

## 기능

### 프로젝트와 병렬 작업

- 검색으로 세션을 찾거나, 최근 세션을 열거나, 프로젝트를 고정하세요. ‘진행 중’ 영역에는 활성 작업과 아직 확인하지 않은 결과가 모입니다. ‘응답 필요’ 필터로 판단을 기다리는 요청을 찾을 수 있습니다.
- 현재 세션 옆에 다른 세션을 열 수 있습니다. 각 패널에는 채팅, 입력란, 초안, 사이드 탭이 따로 있습니다. 구분선을 움직여 너비를 조절할 수 있습니다. 창이 좁아지면 열려 있는 패널 사이를 전환할 수 있고, 창을 다시 넓히면 기존 배치가 복원됩니다.
- 편집기 옆에서 메시지를 받을 대상을 확인하세요. 브랜치와 작업 복사본을 보면 같은 저장소의 두 작업을 구분할 수 있습니다. 채팅을 옆에 연다고 해서 새 Git 작업 복사본이 자동으로 만들어지지는 않습니다.

### 대화, 목표 및 추가 질문

- 에이전트와 기본 대화를 진행하고, 모델을 선택하고, 컨텍스트를 첨부할 수 있습니다. 작업을 목표로 설정하려면 메시지를 보내기 전에 토글을 켜세요. 목표는 일시 중지하거나 재개하거나 지울 수 있습니다.
- 답변에서 텍스트를 선택해 인용문에 관해 질문하거나 `/btw` 명령으로 사이드 채팅을 열 수 있습니다. 추가 질문 대화에는 별도의 기록과 초안이 있습니다. 답변에서 필요한 부분을 기본 초안으로 옮겨도 이미 작성한 텍스트는 그대로 유지되며, 메시지는 직접 보내야 합니다.
- 답변을 받은 뒤에는 다음 메시지 제안을 받아들일 수 있습니다. 네트워크 오류가 발생한 뒤에는 같은 텍스트를 다시 보내지 않고 ‘계속’을 눌러 요청을 이어갈 수 있습니다.
- 중간 코멘트를 포함한 작업 진행 상황을 피드에서 확인할 수 있습니다. 계획, 작업, 컨텍스트, 산출물은 필요할 때 열 수 있으므로 편집기 옆 공간을 계속 차지하지 않습니다.

### 파일, 검사 및 GitHub

- 결과 요약에서 작업 복사본의 변경 사항으로 이동할 수 있습니다. 개요에는 브랜치, 비교 기준, 파일 목록, 추가 및 삭제된 줄이 표시됩니다. 줄에 단 코멘트는 원본 파일 및 diff와의 연결을 유지합니다.
- 답변 옆의 검사 요약에는 실행 명령어와 그 결과가 표시됩니다. 실제로 실행한 검사와 에이전트가 실행을 제안하기만 한 검사를 구분할 수 있습니다.
- pull request 링크는 **세션별로** 모아 표시됩니다. 내비게이션에서 바로 옆 작업의 PR을 확인할 수 있습니다. 같은 링크는 중복 표시되지 않으며, 메타데이터가 있으면 PR이 열려 있는지, 닫혔는지, 이미 병합됐는지 확인할 수 있습니다.
- 로컬 파일은 원본 위치로 이동하거나 Finder에서 관련 작업을 할 수 있습니다. 사이드 영역에서 파일, 터미널, 브라우저를 열 수 있으며, GitHub Releases의 파일 링크는 다운로드를 지원합니다.

### 지침, 메모리 및 다른 도구에서 가져오기

- 프로젝트 편집기에서 기존 `AGENTS.md`를 열거나, 지원되는 대체 파일인 `CLAUDE.md`를 사용하거나, 새 규칙을 만들 수 있습니다. 파일이 외부에서 변경되면 편집기에 충돌 알림이 표시됩니다.
- 메모리에는 개인 메모와 프로젝트 메모가 있습니다. 메모를 모델에 전달하는 기능은 끌 수 있습니다. 대화에서 나온 저장 제안은 수정하거나 수락하거나 거절할 수 있으며, 제안이 표시되는 것만으로는 아무것도 저장되지 않습니다.
- 가져오기 마법사는 Claude Code, Codex, Kimi Code CLI, OpenCode, Gemini CLI, Cursor, Antigravity의 기록과 지원되는 이식용 JSON 형식을 받아들입니다. 메모리와 지침은 미리보기에서 따로 선택합니다. [가져오기 방식 알아보기 →](../guide.ko.md#import)

**채팅 가져오기 마법사.** ‘아틀라스’ 프로젝트에 가져올 대화로 Claude Code와 Codex에서 하나씩, 총 두 개를 선택했습니다. Cursor의 채팅은 가져오지 않습니다.

![채팅 가져오기 마법사: 대상 폴더, 출처 세 곳, 선택한 대화 두 개](../images/chat-import.png)

**프로젝트 메모리.** ‘아틀라스’의 미리보기에는 공통 메모 하나와 프로젝트 메모 두 개가 표시됩니다. ‘요청에 포함’ 표시는 어떤 메모가 모델에 전달되는지 알려 줍니다.

![‘아틀라스’ 프로젝트가 선택된 메모리 설정과 메모별 적용 범위](../images/project-memory.png)

### 개발자 도구와 iOS 시뮬레이터

- 클라이언트는 모델 제공업체, 에이전트, 도구, 권한, 플러그인, MCP 서버 등 OpenCode의 기능을 사용합니다. 개별 연동 기능의 사용 가능 여부는 서비스 설정에 따라 달라집니다.
- 실험용 iOS Simulator 패널에서 채팅 옆에 기기를 표시할 수 있습니다. 기기와 iOS 버전을 선택하고, 실시간 화면을 보며 탭과 스와이프를 할 수 있습니다. macOS, Xcode, 시뮬레이터 런타임이 필요합니다. 에이전트 제어는 선택한 기기에 대해 별도로 켜야 하며, 연동 설정이 필요합니다.

**채팅 옆의 시뮬레이터.** 왼쪽에서는 ‘아틀라스’ 프로젝트의 제스처 점검을 논의하고, 오른쪽에서는 iPhone 17에서 테스트 앱이 실행 중입니다. 기기 화면 위에는 ‘에이전트에 제어권 넘기기’ 버튼이 보입니다.

![‘더스티 로즈’ 테마의 Codeberth: 터치 입력 점검 채팅과 옆 패널에 표시된 iOS 27.2 기반 iPhone 17 시뮬레이터 화면](../images/ios-simulator.png)

<a name="gallery"></a>

## 갤러리

스크린샷은 가상의 ‘아틀라스’ 프로젝트에서 Codeberth 기본 테마인 ‘더스티 로즈’를 적용해 촬영했습니다. 기본 세션에서는 카탈로그 검색을, 옆 세션에서는 라우트를 논의합니다. README의 첫 화면에는 편집기 두 개가 모두 보이며, 위쪽 스크린샷에는 별도의 입력란이 있는 사이드 대화가 보입니다.

**옆 작업의 PR.** ‘카탈로그 라우트’ 세션의 PR 카드가 열려 있고, 검색에 관한 질문 초안은 현재 세션에 그대로 남아 있습니다.

![세션 목록에서 옆 채팅의 pull request 확인](../images/pull-requests.png)

**기본 세션.** 에이전트의 답변, 작업 결과, 초안에 적어 둔 다음 질문입니다.

![변경 계획과 보내지 않은 메시지가 있는 ‘카탈로그 검색’ 채팅](../images/session.png)

**작업 복사본 리뷰.** 왼쪽에는 답변이 그대로 있고, 오른쪽에는 브랜치, 비교 기준, 변경된 파일이 표시됩니다.

![작업 대화 옆에 표시된 src/catalog/search.ts의 Git 변경 사항 패널](../images/review.png)

## 기술

| 구성 요소 | 구현 |
|---|---|
| 데스크톱 앱 | Electron, electron-vite, electron-builder |
| 인터페이스 | TypeScript, SolidJS, Vite, OpenCode 공용 컴포넌트 |
| 서비스 및 도구 | Bun, Effect, Codeberth 변경 사항이 반영된 OpenCode CLI |
| 로컬 데이터 | SQLite, Drizzle ORM. 인터페이스 설정은 앱 프로필에 저장 |
| 검사 | Bun Test, Playwright, 격리된 Chromium 및 Electron 테스트 시나리오 |
| 배포 | Apple Silicon용 DMG 이미지. Codeberth 릴리스 채널은 GitHub Releases |

[앱 계층과 검사 자세히 알아보기 →](../architecture.ko.md)

## 출처 및 라이선스

포크 작성자는 [Maksim Ziryanov (ACAII)](https://github.com/therealacaii)입니다. 기반 소스는 OpenCode이며, 이후 수정 사항은 별도로 반영합니다. 원본 프로젝트 및 기여자: [anomalyco/opencode](https://github.com/anomalyco/opencode). [MIT 라이선스](../../LICENSE).
