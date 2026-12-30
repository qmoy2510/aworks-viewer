# aworks-viewer

A.Works RPA 프로젝트(`.awx`)를 커서(Cursor)와 VS Code에서 **읽기 전용**으로 보는 확장이다. 빈 프로젝트를 새로 만들 수도 있다. 태스크를 누르면 흐름도가 열리고, 블록을 누르면 속성이, 더블클릭하면 C# 코드나 다른 태스크가 열린다.

사용 방법과 파일 구성은 `README.md`에 있다. 이 문서에는 이어서 개발할 때 필요한 것만 적는다.

## 바로 시작하기

- Windows와 VS Code만 있으면 된다. 커서만 있으면 설치 파일은 만들 수 있지만 시험은 돌릴 수 없다. Node.js, npm 설치, 빌드 과정이 없다.
- 순수 JavaScript이고 외부 패키지를 쓰지 않는다. 패키지나 TypeScript, 번들러를 넣으려면 먼저 사용자에게 묻는다.

| 할 일 | 명령 (PowerShell, 저장소 폴더에서) |
|---|---|
| 빠른 시험 | `powershell -ExecutionPolicy Bypass -File .\test\run.ps1` |
| 화면 시험까지 (약 30초) | `powershell -ExecutionPolicy Bypass -File .\test\run.ps1 -UI` |
| 실제 프로젝트로 화면 시험 | `powershell -ExecutionPolicy Bypass -File .\test\run.ps1 -UI -Folder "프로젝트 폴더"` |
| 설치 파일 만들기 | `powershell -ExecutionPolicy Bypass -File .\build-vsix.ps1` |
| 커서에 설치 | `cursor --install-extension .\aworks-viewer-(버전).vsix` 실행 후 커서에서 `Reload Window` |
| VS Code에 설치 | `code --install-extension .\aworks-viewer-(버전).vsix` 실행 후 VS Code에서 `Reload Window` |

VS Code에서 이 폴더를 열고 `F5`를 누르면 설치하지 않고도 확장이 켜진 새 창이 열린다.

## 꼭 지킬 것

사용자가 직접 정했거나 지적한 내용이다. 바꿔야 하면 먼저 묻는다.

- **이미 있는 프로젝트 파일을 고치지 않는다.** 파일을 쓰는 코드는 새 프로젝트를 만드는 `src/createProject.js`에만 두고, 폴더나 파일이 이미 있으면 멈춘다. 시험할 때도 실제 프로젝트는 읽기만 하고, 새 프로젝트는 임시 폴더에만 만든다.
- **저장소는 공개다. 실제 업무 프로젝트의 이름, 코드, 셀렉터, 계정, 개인 경로를 넣지 않는다.** 한 번 올리면 지워도 기록에 남는다. 시험 데이터는 `test/sample.js`처럼 지어낸 것만 쓰고, 화면 그림도 올리지 않는다. 커밋 메시지도 마찬가지다.
- 커밋에 개인 이메일이 들어가지 않게 한다. 새로 clone했으면 `git config user.email`을 확인하고, GitHub의 noreply 주소가 아니면 사용자에게 알린다.
- **주로 커서에서 쓴다.** 커서와 VS Code에서 모두 되어야 한다. 사용 방법이나 메뉴를 안내할 때는 커서를 먼저 적는다.
- **연 폴더의 프로젝트만 보여준다.** PC에 있는 다른 프로젝트를 찾아 나서지 않는다.
- **한 번 클릭은 속성 보기, 더블클릭은 열기다.** 한 번 클릭으로 다른 화면으로 넘어가지 않는다. 왼쪽 목록은 한 번 클릭으로 연다.
- 마우스 오른쪽 버튼을 누른 채 끌면 화면이 움직인다.
- 흐름도 모양 두 가지(`simple`, `studio`)를 모두 유지한다. 화면을 고치면 둘 다 시험한다. 기본값은 `simple`이고, Studio를 따라 하는 것보다 보기 편한 것이 먼저다.
- 코드 화면에 C# 언어(`csharp`)나 `.cs`를 쓰지 않는다. C# Dev Kit이 켜져 오류 창이 뜬다. 전용 언어 `aworks-csharp`를 쓴다.
- Studio 설치 폴더의 번역 파일이나 그림을 복사해 넣지 않는다. 다른 회사의 자료다.

## 글과 코드

- 답변, 주석, 화면 문구, 커밋 메시지는 한국어로 쓴다. 화면 문구는 짧고 쉬운 말로 쓴다.
- 확인하지 못한 내용은 **(추론)** 이나 "확인 필요"로 표시하고, 실행하지 않은 것을 실행한 것처럼 쓰지 않는다.
- 들여쓰기는 탭, 줄바꿈은 LF다. 한글이 든 `.ps1`은 UTF-8(BOM 있음)로 저장한다. BOM이 없으면 Windows PowerShell 5.1에서 글자가 깨진다.
- 요청하지 않은 구조 변경이나 이름 변경은 하지 않는다.

## 동작 구조

```
.awx 파일 → src/projects.js (찾기, 읽기) → src/awxParser.js (이벤트 목록)
	→ extension.js (왼쪽 목록, 코드 화면, 흐름도 탭)
	→ src/flowHtml.js → flowSimple.js 또는 flowStudio.js (흐름도 HTML)
	→ src/properties.js (속성 창에 보낼 이름과 값)
src/createProject.js : 빈 프로젝트 만들기 (목록 위의 + 버튼)
media/flow.js : 흐름도 화면 안에서 도는 코드. extension.js와는 메시지로만 주고받는다.
```

| 메시지 | 방향 | 뜻 |
|---|---|---|
| `{ type: 'select', id }` | 화면 → 확장 | 속성을 달라 |
| `{ type: 'properties', id, view }` | 확장 → 화면 | 속성. 이벤트가 없어졌으면 `view`가 없음 |
| `{ type: 'changed' }` | 확장 → 화면 | 파일을 다시 읽었다. 속성 창이 열려 있으면 속성을 다시 달라고 한다 |
| `{ type: 'code', id }` | 화면 → 확장 | 코드를 옆에 열기 |
| `{ type: 'task', name }` | 화면 → 확장 | 태스크 흐름도 열기 |

- 파일이 바뀌면 `extension.js`의 감시(`createFileSystemWatcher`)가 0.3초 모았다가 새로 고침 버튼과 같은 `refresh`를 부른다. 폴더를 통째로 옮기거나 지우면 안의 파일 신호는 오지 않으므로, 연 폴더 바로 아래의 생김 / 없어짐도 본다.
- 흐름도 상자는 `data-id`(이벤트 ID), 열 수 있는 상자는 `data-code`나 `data-task`를 갖는다. 새 모양을 만들어도 이 이름을 지켜야 `flow.js`가 동작한다.
- 파일에서 온 글자는 HTML에 넣기 전에 `escapeHtml`을 거친다. 속성 창은 `textContent`로만 그린다.

## `.awx` 파일에서 알아 둘 것

A.Works 3.1과 3.4 프로젝트를 읽으며 확인한 내용이다.

- UTF-8(BOM 있음) XML이다. 이벤트의 속성은 대부분 XML 속성으로, 일부(`Add Column`의 `DataTable` 등)는 자식 요소의 글자로 적혀 있다.
- 실행 순서는 적힌 순서가 아니라 맨 아래 `<Links>`를 따라간다. 묶음 안의 첫 이벤트는 `Source="GroupStart"`로 연결된다.
- 묶음(If, For, Try Catch 등)은 안쪽에 `<Nodes>`가 있는지로 가린다. `IsCollapsed` 속성은 묶음이 아닌 `Continue`에도 있다.
- Catch는 `<Exception><Nodes><Nodes>`로 한 단계 더 들어가 있다.
- 넘기는 Input / Output은 `Call Task`와 `Sub Task`는 이벤트 안에, 시작 프로세스의 태스크 상자는 파일 맨 위 `<InputOutputVariables>`에 `Target`으로 적혀 있다.
- 파일의 이름과 Studio 화면의 이름이 다른 것이 있다. (`IsDisable` → Disable, `TypeOption` → Option, `MaxmizeWindow` → Maximize Window) 이름표는 `src/properties.js`의 `LABELS`에 있다.
- `JavaScript` 속성은 base64로 적혀 있다.
- 2.x 파일에는 메모(`Comment`)가 이벤트와 함께 `<Nodes>` 안에 있다. 제목은 `TitleName`이 아니라 `Name`에 있고 연결선이 없다. (공식 예제에서 확인)
- 이벤트 ID는 한 파일 안에서 겹치지 않아야 하지만, 직접 만든 파일은 겹칠 수 있다. 빠뜨리지 않고 보여주려고 두 번째부터 `ID (2)`처럼 바꿔 쓴다.
- 빈 프로젝트는 `process.json`, `프로젝트이름.awx`, `.Resource` 폴더로 되어 있다. `src/createProject.js`가 만드는 내용은 Studio 3.4.0이 만든 것과 버전만 다르다. 버전은 실제 개발 환경에 맞춰 `3.1.0.0`으로 적는다.
- 줄바꿈은 CRLF다.

## 커서에서 알아 둘 것

커서(VS Code 1.128 기반)를 임시 설정으로 띄워 확인한 내용이다.

- 확장이 저절로 켜지고, 목록, 흐름도, 한 번 클릭의 속성, 코드 보기, 새 프로젝트의 흐름도가 동작한다. 확인용 확장으로 실행해 본 결과다.
- 자동 반영(목록, 흐름도, 코드)과 같은 파일을 탭 하나로 여는 것은 커서 3.36(VS Code 1.151 기반)에서 같은 방법으로 확인했다.
- 새 설정으로 띄우면 로그인 화면이 덮여 화면을 눌러 보는 시험은 할 수 없다. 로그인을 우회하지 않는다. 더블클릭, 끌기, 확대와 아이콘 자리는 사용자에게 확인을 부탁한다.
- 커서의 바탕이 되는 VS Code는 최신보다 늦을 수 있다. 새 VS Code 기능은 커서에 있는지 확인하고 쓰며, `package.json`의 `engines`를 함부로 올리지 않는다.
- 아이콘 줄이 기본으로 가로(`workbench.activityBar.orientation`)다. 아이콘 자리에 기대지 말고 명령으로도 열 수 있게 한다.

## 겪은 문제

- **더블클릭이 빗나감** : 한 번 눌렀을 때 속성 창이 바로 열리면 상자가 움직인다. 그래서 창이 닫혀 있을 때만 0.3초 기다렸다가 연다.
- **새로 고침 뒤 옆으로 밀림** : 화면을 다시 그리면 위치가 처음으로 돌아가므로, 확대 / 위치 / 선택 / 접힘을 `setState`에 저장했다가 되돌린다.
- **속성 창이 옛 값으로 남음** : 속성만 바뀌면 흐름도 HTML은 그대로라 화면이 다시 그려지지 않는다. 그래서 `changed`를 따로 보낸다.
- **같은 태스크가 탭 두 개로 열림** : VS Code가 주는 경로는 `c:`, 직접 만든 경로는 `C:`로 시작해 다른 파일로 보였다. 파일 경로를 비교할 때는 소문자로 맞춘다.
- **끌기가 끝나지 않음** : 화면 밖에서 버튼을 놓으면 신호가 오지 않는다. `setPointerCapture`로 잡고, 버튼이 떨어졌는지도 확인한다.
- **시험용 VS Code에 연결되지 않음** : 방금 쓴 디버깅 포트를 다시 쓰면 생긴다. 실행할 때마다 포트와 설정 폴더를 새로 만든다.
- **화면 시험의 새 프로젝트 단계가 실패함** : 시험 중에 VS Code 창을 하나 더 띄웠을 때 한 번 생겼고, 따로 돌리면 통과했다. 다른 창이 앞으로 나와 입력 창이 닫힌 것으로 보인다. (추론) 화면 시험은 다른 창 시험과 겹치지 않게 돌린다.
- **화면 시험의 첫 클릭에서 속성이 안 나옴** : VS Code를 막 켠 뒤라 0.4초 ~ 1.2초로 들쭉날쭉했다. 클릭이 사라진 적은 없다. (10번 측정) 정해진 시간만 기다리지 말고 `until`로 나올 때까지 본다. 실패한 순간의 화면은 `(모양)-실패.png`로 남는다.
- 흐름도 밖으로 나가는 끌기는 자동으로 시험할 수 없다. 직접 확인해야 한다.

## 작업 순서

1. 고친다. 동작을 바꾸면 시험도 추가한다.
2. `test\run.ps1 -UI`가 모두 통과하는지 보고, 저장된 화면 그림도 눈으로 확인한다.
3. 사용자가 쓰는 동작이 바뀌었으면 `package.json`의 `version`을 올리고 `README.md`를 맞춘다. 구조나 정한 내용이 바뀌었으면 이 문서도 맞춘다.
4. `build-vsix.ps1`로 설치 파일을 만들고 커서와 VS Code의 설치 명령을 알려 준다. `.vsix`는 커밋하지 않는다.
5. 커밋한다. 사용자는 개발한 것을 계속 GitHub에 올리기로 했으므로, 올려도 되는지 묻고 `main`에 올린다.

## 설치 파일 자동 올리기

- `main`에 올리면 GitHub Actions(`.github/workflows/release.yml`)가 빠른 시험을 돌린다. `package.json`의 `version`이 새것이면 `v(버전)` 태그와 함께 Releases에 `aworks-viewer.vsix`를 올린다.
- **확장의 동작을 고치고 버전을 올리지 않으면 쓰는 사람에게 전달되지 않는다.** 설명서나 시험만 고쳤으면 버전을 그대로 둔다.
- 파일 이름에 버전을 넣지 않는다. README의 내려받기 주소가 이 이름을 쓴다.
- 화면 시험은 GitHub에서 돌리지 않는다. 올리기 전에 PC에서 `test\run.ps1 -UI`로 확인한다.
- 올린 뒤에는 저장소의 Actions에서 성공했는지, Releases에 새 버전이 나왔는지 확인한다.

## 나중에 할 수 있는 것

사용자가 "나중에"로 미룬 것이다. 먼저 꺼내지 말고, 요청하면 시작한다.

- 코드 수정 기능 (Studio가 열려 있을 때 파일을 고치면 서로 덮어쓸 수 있으니 방법부터 정한다)
- VS Code 스토어 등록 (`publisher`가 지금은 `local`이다)

그 밖에 아직 없는 기능은 `README.md` 맨 아래에 있다.
