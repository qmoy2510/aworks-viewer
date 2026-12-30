# A.Works 프로젝트 보기

A.Works RPA 프로젝트의 태스크 흐름도, 이벤트, C# 코드를 커서(Cursor)와 VS Code에서 읽기 전용으로 보는 확장이다. 빈 프로젝트를 새로 만들 수도 있다. 이미 있는 프로젝트 파일은 고치지 않는다. 개인이 만든 것이며 A.Works의 공식 제품이 아니다.

## 설치

1. [다운로드 페이지](https://github.com/qmoy2510/aworks-viewer/releases/latest)에서 `aworks-viewer.vsix`를 내려받는다.
2. 커서나 VS Code에서 `Ctrl` + `Shift` + `P` → `Extensions: Install from VSIX...`를 실행하고 내려받은 파일을 고른다.
3. `Ctrl` + `Shift` + `P` → `Reload Window`를 실행한다.

PowerShell에서는 명령으로도 설치할 수 있다. 먼저 파일을 내려받는다.

```powershell
curl.exe -L -o "$env:TEMP\aworks-viewer.vsix" https://github.com/qmoy2510/aworks-viewer/releases/latest/download/aworks-viewer.vsix
```

커서에 설치한다. VS Code는 `cursor` 대신 `code`를 쓴다.

```powershell
cursor --install-extension "$env:TEMP\aworks-viewer.vsix"
```

- 커서와 VS Code는 확장을 따로 보관한다. 둘 다 쓰면 각각 설치한다.
- 새 버전도 같은 방법으로 설치한다. 자동으로 바뀌지는 않는다.

## 커서에서 쓰기

흐름도, 속성, 코드 보기, 새 프로젝트 만들기는 VS Code와 같다. 화면 배치가 달라 아래만 다르다.

| 할 일 | 방법 |
|---|---|
| 프로젝트 열기 | `File` → `Open Folder`로 A.Works 프로젝트 폴더를 연다. A.Works 목록이 바로 열린다 |
| 목록 다시 보기 | `Ctrl` + `Shift` + `P` → `A.Works`를 적고 `Focus on 프로젝트 View`를 고른다 |
| A.Works 아이콘 찾기 | 커서는 아이콘 줄이 왼쪽 세로 막대가 아니라 옆 창에 가로로 있다. 아이콘이 많아 보이지 않으면 위의 방법으로 연다 |
| 새 프로젝트 만들기 | 목록 위의 `+` 버튼. 또는 `Ctrl` + `Shift` + `P` → `A.Works: 새 프로젝트(프로세스) 생성` |
| 흐름도 모양 바꾸기 | `Ctrl` + `Shift` + `P` → `Open Settings (UI)` → `aworks`를 찾아 `Flow Style`에서 고른다 |

아이콘 줄을 VS Code처럼 세로로 두려면 같은 설정 화면에서 `workbench.activityBar.orientation`을 `vertical`로 바꾸고 커서를 다시 켠다.

## 사용 방법

1. `Open Folder`로 A.Works 프로젝트 폴더(`process.json`이 있는 폴더)를 연다. A.Works 목록이 바로 열린다. 다른 화면으로 옮긴 뒤에는 A.Works 아이콘을 누른다.
2. 태스크를 누르면 흐름도가 열리고, 목록에서도 이벤트가 실행 순서대로 펼쳐진다.
3. 흐름도에서 상자나 묶음의 제목을 한 번 누르면 오른쪽에 속성이 나온다. `Esc`나 `×`로 닫는다. `Code Expression`을 더블클릭하면 안에 든 C# 코드가, 태스크 상자나 `Call Task`를 더블클릭하면 그 태스크의 흐름도가 열린다. 목록에서는 한 번만 눌러도 열린다.
4. Studio나 AI가 파일을 저장하면 목록, 흐름도, 속성, 코드 화면이 저절로 바뀐다. 바뀌지 않으면 목록 위의 새로 고침 버튼을 누른다.

### 새 프로젝트 만들기

1. A.Works 목록 위의 `+` 버튼을 누르고 프로젝트 이름을 적는다.
2. 만들 곳을 고른다. Studio가 쓰는 `내 문서\aworks\RPAXmlData`가 있으면 맨 위에 나온다.
3. Start만 있는 빈 프로젝트가 만들어지고 흐름도가 열린다. 이벤트는 Studio에서 넣는다.

- 파일은 3.1 형식(`3.1.0.0`)으로 만든다.
- 같은 이름의 폴더가 이미 있거나 고른 곳이 다른 프로젝트 안이면 만들지 않는다.
- 연 폴더 밖에 만들었으면 목록에는 나오지 않는다. 알림의 `새 창에서 열기`로 연다.

### 알아 둘 점

- 연 폴더 안의 프로젝트만 나온다. `RPAXmlData`처럼 프로젝트가 모여 있는 폴더를 열면 그 안의 프로젝트가 모두 나온다.
- 저절로 바뀌는 것은 연 폴더 안의 프로젝트뿐이다. 연 폴더 밖에 새로 만든 프로젝트의 흐름도는 새로 고침 버튼을 눌러야 바뀐다.
- 흐름도 모양은 설정(VS Code는 `Ctrl` + `,`, 커서는 위의 표 참고)에서 `aworks`를 찾아 `Flow Style`로 고른다. 바꾸면 바로 적용된다.
	- `간단하게`(기본값) : 색이 있는 상자는 더블클릭으로 열 수 있다. 파란색은 코드, 보라색은 다른 태스크다. 이벤트가 없는 Then / Else는 나오지 않는다.
	- `Studio와 비슷하게` : 아이콘이 있는 카드 모양이고, 빈 Then / Else도 나온다.
- 흐름도는 `Ctrl` + 휠로 확대 / 축소한다. 마우스 오른쪽 버튼을 누른 채 끌면 화면이 움직이고, 빈 곳에서는 왼쪽 버튼으로도 된다. 묶음은 제목 줄의 화살표를 누르거나 제목을 더블클릭해서 접고 펼치며, 처음에는 Studio에서 저장한 상태로 나온다.
- 속성 창에는 이벤트의 속성, 태스크에 넘기는 Input / Output, 공통 속성이 나온다. 이름은 Studio 화면을 따르고, 따옴표로 직접 적은 비밀번호는 가린다.
- `연결 안 됨`은 들어오는 연결선이 없는 이벤트, `사용 안 함`은 Studio에서 꺼 둔 이벤트다. 메모(`Comment`)는 원래 선으로 잇지 않으므로 `연결 안 됨`을 붙이지 않는다.

## 시험 실행

VS Code에서 이 폴더를 열고 `F5`를 누르면 확장이 켜진 새 창이 열린다.

자동 시험은 PowerShell에서 실행한다. Node.js는 없어도 되지만 VS Code는 있어야 한다. 커서만 있는 PC에서는 돌릴 수 없다.

```powershell
powershell -ExecutionPolicy Bypass -File .\test\run.ps1
```

`-UI`를 붙이면 VS Code를 따로 띄워 흐름도까지 시험한다. (약 30초)

## 설치 파일 만들기

고친 내용을 바로 써 보려면 PowerShell에서 설치 파일을 만들어 설치한다.

```powershell
powershell -ExecutionPolicy Bypass -File .\build-vsix.ps1
```

`main`에 새 버전을 올리면 GitHub이 설치 파일을 만들어 다운로드 페이지에 올린다. 버전은 `package.json`의 `version`이다.

## 파일 구성

| 파일 | 내용 |
|---|---|
| `extension.js` | 목록, 코드 보기 화면, 버튼 |
| `src/awxParser.js` | `.awx`를 읽어 이벤트 목록으로 바꿈 |
| `src/flowHtml.js`, `media/flow.*` | 흐름도 화면에서 두 모양이 함께 쓰는 부분 |
| `src/flowSimple.js`, `media/flow-simple.css` | 흐름도 모양 : 간단하게 |
| `src/flowStudio.js`, `media/flow-studio.css` | 흐름도 모양 : Studio와 비슷하게 |
| `src/properties.js` | 속성 창에 보여줄 이름과 값 |
| `src/createProject.js` | 빈 프로젝트 만들기. 파일을 쓰는 유일한 코드 |
| `src/projects.js` | 프로젝트와 태스크 목록 |
| `syntaxes/` | 코드 화면의 색. VS Code에 기본으로 있는 C# 색 규칙을 빌려 쓴다. C# 파일로 열지 않아 C# Dev Kit이 켜지지 않는다 |
| `test/run.ps1` | 시험 실행 |
| `test/parser.test.js` | 파일 읽기, 흐름도, 속성 시험 |
| `test/ui.test.js`, `test/sample.js` | 실제 VS Code에서 하는 화면 시험과 가상 프로젝트 |
| `build-vsix.ps1` | 설치 파일 만들기 |
| `.github/workflows/release.yml` | 새 버전의 설치 파일을 다운로드 페이지에 자동으로 올림 |
| `CLAUDE.md` | Claude Code로 이어서 작업할 때 읽는 안내 |

## 아직 없는 기능

기존 프로젝트에 태스크 추가, 라이브러리(`.Library`) 태스크 보기, 태스크의 변수 목록 표시, 코드 검색, 실행 기록 보기, 흐름도의 캡처 이미지, 코드 수정
