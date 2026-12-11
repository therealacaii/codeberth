<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="docs/images/codeberth-wordmark.svg">
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/codeberth-wordmark-dark.gif">
    <img src="docs/images/codeberth-wordmark-light.gif" width="254" alt="Codeberth">
  </picture>
</p>

<p align="center">Codeberth는 한 프로젝트에서 여러 작업을 병행할 수 있도록 만든 <a href="https://github.com/anomalyco/opencode">OpenCode Desktop</a> 포크입니다.</p>

<p align="center">
  <a href="https://github.com/therealacaii/codeberth/releases/download/2.5.0-codeberth.20/Codeberth-2.5.0-20-arm64.dmg">Codeberth 2.5.0 (20) · DMG · Apple Silicon</a> ·
  <a href="https://github.com/therealacaii/codeberth/releases/tag/2.5.0-codeberth.20">릴리스 및 SHA-256</a>
</p>

<p align="center">
  <a href="README.md">English</a> |
  <a href="README.zh.md">简体中文</a> |
  <a href="README.zht.md">繁體中文</a> |
  <a href="README.ko.md">한국어</a> |
  <a href="README.de.md">Deutsch</a> |
  <a href="README.es.md">Español</a> |
  <a href="README.fr.md">Français</a> |
  <a href="README.it.md">Italiano</a> |
  <a href="README.da.md">Dansk</a> |
  <a href="README.ja.md">日本語</a> |
  <a href="README.pl.md">Polski</a> |
  <a href="README.ru.md">Русский</a> |
  <a href="README.bs.md">Bosanski</a> |
  <a href="README.ar.md">العربية</a> |
  <a href="README.no.md">Norsk</a> |
  <a href="README.br.md">Português (Brasil)</a> |
  <a href="README.th.md">ไทย</a> |
  <a href="README.tr.md">Türkçe</a> |
  <a href="README.uk.md">Українська</a> |
  <a href="README.bn.md">বাংলা</a> |
  <a href="README.gr.md">Ελληνικά</a> |
  <a href="README.vi.md">Tiếng Việt</a>
</p>

![하나의 창에 나란히 열린, 메시지 수신 대상과 초안이 서로 다른 두 Codeberth 세션](docs/images/split.png)

한 세션에서는 검색 기능을 수정하고, 다른 세션에서는 라우트를 점검합니다. 두 세션을 나란히 열어 각각의 초안을 남겨 두고, 현재 세션을 벗어나지 않고도 옆 작업의 PR을 확인할 수 있습니다.

## OpenCode v2.5.0과 비교해 달라진 점

| 이런 상황에서 | Codeberth가 추가한 기능 |
|---|---|
| 두 작업을 동시에 진행할 때 | 모든 기능을 갖춘 세션을 나란히 열 수 있습니다. 각 세션에 편집기, 메시지 수신 대상, 사이드 탭이 따로 있으며, 패널 너비와 초안도 저장됩니다. |
| 답변의 세부 내용이 궁금하지만 이미 본 질문을 작성해 둔 경우 | 선택한 인용문을 바탕으로 사이드 대화를 열 수 있습니다. 대화 전체를 옮기지 않고 필요한 부분 하나만 골라 기본 초안에 넣을 수 있습니다. |
| 옆 작업의 pull request가 준비된 경우 | 세션 목록의 해당 항목에서 바로 PR 카드를 열 수 있습니다. 활성 채팅을 바꾸지 않고 상태와 링크를 확인할 수 있습니다. |
| 다른 도구에서 옮겨 오는 경우 | 가져오기 마법사가 여러 출처에서 선택한 채팅을 한 프로젝트로 모아 줍니다. 규칙과 메모는 미리보기를 확인한 뒤 별도로 가져올 수 있습니다. |
| 여러 모델이 프로젝트 규칙을 알아야 할 때 | 지침 파일 편집기와 개인 및 프로젝트 범위로 나뉜 관리형 메모리를 제공합니다. 무엇을 저장하고 모델에 전달할지 직접 선택할 수 있습니다. |
| 에이전트와 함께 iOS 앱을 점검할 때 | 실험용 시뮬레이터 패널에서 대화 옆에 실시간 화면을 띄울 수 있습니다. 에이전트에 제어권을 넘기려면 별도로 조작해야 합니다. |

모델 선택, 도구 실행, 권한, MCP는 OpenCode에서 제공합니다. 이 포크는 공유 로컬 기록과의 호환성을 유지하며, 주요 변경 사항은 작업 창, 데이터 가져오기, 컨텍스트 관리에 집중되어 있습니다.

![‘아틀라스’ 프로젝트의 기본 작업 옆에 열린, 빈 검색어에 관한 추가 질문](docs/images/side-chat.png)

## 문서

| 하려는 작업 | 참고할 문서 |
|---|---|
| 앱을 설치하거나 업데이트하고 사용을 시작하기 | [설치 및 첫 실행](docs/guide.ko.md) |
| 작업 창의 도구 살펴보기 | [기능](#features) · [갤러리](#gallery) |
| 대화, 규칙, 메모 가져오기 | [가져오기 및 메모리](docs/guide.ko.md#import) |
| 기록, 설정, 도구가 어디에 있는지 알아보기 | [아키텍처, 기술 스택 및 프로젝트 구조](docs/architecture.ko.md) |

## 코드 리뷰

이 포크의 기반은 [OpenCode v2.5.0](https://github.com/anomalyco/opencode/tree/v2.5.0)입니다. [검토한 `main` 스냅샷](https://github.com/therealacaii/codeberth/tree/1d3c5c7a5883dcb66238f23be636a6bc8253f95a)을 기준으로 차이는 **408개 파일, +15 235 / −10 693줄**입니다. 이 집계에는 문서, 테스트, 자동 생성된 클라이언트, 삭제된 업스트림 워크플로가 포함됩니다.

CLI는 이 포크의 소스에서 빌드해 앱에 포함합니다. 공개 저장소에는 Codeberth용 GitHub Actions가 없으며, 린터와 타입 검사, 일부 테스트는 로컬에서 실행합니다. 테스트 커버리지 비율은 공개되지 않았습니다.

[변경 사항 목록, 비교 명령어 및 테스트 링크](docs/architecture.ko.md#compare-with-opencode)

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
- 가져오기 마법사는 Claude Code, Codex, Kimi Code CLI, OpenCode, Gemini CLI, Cursor, Antigravity의 기록과 지원되는 이식용 JSON 형식을 받아들입니다. 메모리와 지침은 미리보기에서 따로 선택합니다. [가져오기 방식 알아보기 →](docs/guide.ko.md#import)

**채팅 가져오기 마법사.** ‘아틀라스’ 프로젝트에 가져올 대화로 Claude Code와 Codex에서 하나씩, 총 두 개를 선택했습니다. Cursor의 채팅은 가져오지 않습니다.

![채팅 가져오기 마법사: 대상 폴더, 출처 세 곳, 선택한 대화 두 개](docs/images/chat-import.png)

**프로젝트 메모리.** ‘아틀라스’의 미리보기에는 공통 메모 하나와 프로젝트 메모 두 개가 표시됩니다. ‘요청에 포함’ 표시는 어떤 메모가 모델에 전달되는지 알려 줍니다.

![‘아틀라스’ 프로젝트가 선택된 메모리 설정과 메모별 적용 범위](docs/images/project-memory.png)

### 개발자 도구와 iOS 시뮬레이터

- 클라이언트는 모델 제공업체, 에이전트, 도구, 권한, 플러그인, MCP 서버 등 OpenCode의 기능을 사용합니다. 개별 연동 기능의 사용 가능 여부는 서비스 설정에 따라 달라집니다.
- 실험용 iOS Simulator 패널에서 채팅 옆에 기기를 표시할 수 있습니다. 기기와 iOS 버전을 선택하고, 실시간 화면을 보며 탭과 스와이프를 할 수 있습니다. macOS, Xcode, 시뮬레이터 런타임이 필요합니다. 에이전트 제어는 선택한 기기에 대해 별도로 켜야 하며, 연동 설정이 필요합니다.
- Codeberth 기능은 러시아어·영어 인터페이스, 키보드 조작, 좁은 창에 맞는 레이아웃을 지원합니다.

**채팅 옆의 시뮬레이터.** 왼쪽에서는 ‘아틀라스’ 프로젝트의 제스처 점검을 논의하고, 오른쪽에서는 iPhone 17에서 테스트 앱이 실행 중입니다. 기기 화면 위에는 ‘에이전트에 제어권 넘기기’ 버튼이 보입니다.

![‘더스티 로즈’ 테마의 Codeberth: 터치 입력 점검 채팅과 옆 패널에 표시된 iOS 27.2 기반 iPhone 17 시뮬레이터 화면](docs/images/ios-simulator.png)

<a name="gallery"></a>

## 갤러리

스크린샷은 가상의 ‘아틀라스’ 프로젝트에서 Codeberth 기본 테마인 ‘더스티 로즈’를 적용해 촬영했습니다. 기본 세션에서는 카탈로그 검색을, 옆 세션에서는 라우트를 논의합니다. README의 첫 화면에는 편집기 두 개가 모두 보이며, 위쪽 스크린샷에는 별도의 입력란이 있는 사이드 대화가 보입니다.

**옆 작업의 PR.** ‘카탈로그 라우트’ 세션의 PR 카드가 열려 있고, 검색에 관한 질문 초안은 현재 세션에 그대로 남아 있습니다.

![세션 목록에서 옆 채팅의 pull request 확인](docs/images/pull-requests.png)

**기본 세션.** 에이전트의 답변, 작업 결과, 초안에 적어 둔 다음 질문입니다.

![변경 계획과 보내지 않은 메시지가 있는 ‘카탈로그 검색’ 채팅](docs/images/session.png)

**작업 복사본 리뷰.** 왼쪽에는 답변이 그대로 있고, 오른쪽에는 브랜치, 비교 기준, 변경된 파일이 표시됩니다.

![작업 대화 옆에 표시된 src/catalog/search.ts의 Git 변경 사항 패널](docs/images/review.png)

## 기술

| 구성 요소 | 구현 |
|---|---|
| 데스크톱 앱 | Electron, electron-vite, electron-builder |
| 인터페이스 | TypeScript, SolidJS, Vite, OpenCode 공용 컴포넌트 |
| 서비스 및 도구 | Bun, Effect, Codeberth 변경 사항이 반영된 OpenCode CLI |
| 로컬 데이터 | SQLite, Drizzle ORM. 인터페이스 설정은 앱 프로필에 저장 |
| 검사 | Bun Test, Playwright, 격리된 Chromium 및 Electron 테스트 시나리오 |
| 배포 | Apple Silicon용 DMG 이미지. Codeberth 릴리스 채널은 GitHub Releases |

[앱 계층과 검사 자세히 알아보기 →](docs/architecture.ko.md)

## 출처 및 라이선스

포크 작성자는 [Maksim Ziryanov (ACAII)](https://github.com/therealacaii)입니다. 기반 소스는 OpenCode `v2.5.0`이며, 이후 수정 사항은 별도로 반영합니다. 원본 프로젝트 및 기여자: [anomalyco/opencode](https://github.com/anomalyco/opencode). [MIT 라이선스](LICENSE).
