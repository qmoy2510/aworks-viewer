'use strict';
// 가상 데이터로 파일 읽기를 시험한다. 실행 방법은 README.md 참고

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { parseXml, parseAwx, findEvent } = require('../src/awxParser');
const { listProjects, listAwxFiles, readAwx } = require('../src/projects');
const { renderFlow, renderPage } = require('../src/flowHtml');
const { describeEvent } = require('../src/properties');
const { checkProjectName, createProject } = require('../src/createProject');

const SAMPLE = `\uFEFF<?xml version="1.0" encoding="utf-8"?>
<Task>
  <Version>3.1.0.0</Version>
  <List>
    <StartNodeID>Start</StartNodeID>
    <Nodes>
      <StartBlock ID="Start" Y="100" />
      <WriteLog ID="log-end" Y="150" TitleName="(웹) 시험 종료" />
      <CodeExpression ID="code-1" Y="900" TitleName="(웹) 시험 코드" CodeExpression="if (a &lt; 1 &amp;&amp; b > 2)&#xD;&#xA;{&#xD;&#xA;&#x9;str_A = &quot;가&quot;;&#xD;&#xA;}" />
      <TryCatch ID="try-1" Y="300" TitleName="시험 처리">
        <Try><StartNodeID>if-1</StartNodeID><Nodes>
          <If ID="if-1" Y="10" TitleName="시험 결과">
            <Then><StartNodeID>for-1</StartNodeID><Nodes>
              <For ID="for-1" Y="10" TitleName="반복"><Loop><StartNodeID>key-1</StartNodeID><Nodes>
                <KeyInput ID="key-1" Y="10" TitleName="키 입력" IsDisable="True" />
              </Nodes></Loop></For>
            </Nodes></Then>
            <Else><StartNodeID /><Nodes /></Else>
          </If>
        </Nodes></Try>
        <Exception><StartNodeID /><Nodes /></Exception>
        <Exceptions><Exception Index="0"><Nodes><StartNodeID /><Nodes>
          <CodeExpression ID="code-catch" Y="10" TitleName="실패_실패사유 기재" CodeExpression="x" />
        </Nodes></Nodes><Variable Name="ex"></Variable></Exception></Exceptions>
        <Finally><StartNodeID /><Nodes /></Finally>
      </TryCatch>
      <MaxmizeWindow ID="alone" Y="50" />
      <Task ID="box" Y="60" FileName="Task_Web_Test.awx" />
    </Nodes>
  </List>
  <Links>
    <Link Source="Start" Target="code-1" />
    <Link Source="code-1" Target="try-1" />
    <Link Source="GroupStart" Target="if-1" />
    <Link Source="GroupStart" Target="for-1" />
    <Link Source="GroupStart" Target="key-1" />
    <Link Source="GroupStart" Target="code-catch" />
    <Link Source="try-1" Target="log-end" />
  </Links>
</Task>`;

function withTempFolder(run) {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aworks-viewer-'));
	try {
		run(root);
	} finally {
		fs.rmSync(root, { recursive: true, force: true });
	}
}

const tests = {
	'연결선 순서대로 놓고, 연결 안 된 이벤트는 뒤에 붙임'() {
		const awx = parseAwx(SAMPLE);
		assert.strictEqual(awx.version, '3.1.0.0');
		assert.deepStrictEqual(awx.events.map((e) => e.id), ['code-1', 'try-1', 'log-end', 'alone', 'box']);
		assert.deepStrictEqual(awx.events.map((e) => e.linked), [true, true, true, false, false]);
	},
	'코드의 줄바꿈, 탭, 기호를 되돌림'() {
		const event = findEvent(parseAwx(SAMPLE).events, 'code-1');
		assert.strictEqual(event.code, 'if (a < 1 && b > 2)\r\n{\r\n\tstr_A = "가";\r\n}');
	},
	'묶음 안을 읽고 빈 묶음은 빼며, 반복은 단계를 나누지 않음'() {
		const awx = parseAwx(SAMPLE);
		assert.deepStrictEqual(findEvent(awx.events, 'try-1').groups.map((g) => g.label), ['Try', 'Catch']);
		assert.deepStrictEqual(findEvent(awx.events, 'if-1').groups.map((g) => g.label), ['Then']);
		assert.deepStrictEqual(findEvent(awx.events, 'for-1').groups.map((g) => g.label), ['']);
		assert.strictEqual(findEvent(awx.events, 'key-1').disabled, true);
	},
	'제목이 없으면 태스크 이름이나 이벤트 종류를 씀'() {
		const awx = parseAwx(SAMPLE);
		assert.strictEqual(findEvent(awx.events, 'alone').title, 'Maximize Window');
		assert.strictEqual(findEvent(awx.events, 'box').title, 'Task_Web_Test');
		assert.strictEqual(findEvent(awx.events, '없는 ID'), undefined);
	},
	'흐름도 : 이어진 이벤트에만 화살표, 접힘 상태, 빈 Else 숨김, 누를 곳'() {
		const sample = SAMPLE.replace('<TryCatch ID="try-1"', '<TryCatch ID="try-1" IsCollapsed="true"').replace('시험 종료', '&lt;script&gt;&quot;');
		const awx = parseAwx(sample);
		assert.deepStrictEqual(awx.events.map((e) => e.follows), [true, true, true, false, false]);
		assert.strictEqual(findEvent(awx.events, 'if-1').follows, true);
		const html = renderFlow(awx);
		assert.strictEqual(html.match(/class="arrow"/g).length, 3);
		assert.strictEqual(html.match(/class="gap"/g).length, 2);
		assert.match(html, /<details class="group" data-id="try-1"><summary title="Try Catch/);
		assert.match(html, /<\/span>Then </);
		assert.ok(!html.includes('</span>Else '), '비어 있는 Else가 나옴');
		assert.match(html, /data-code="code-1"/);
		assert.match(html, /data-task="Task_Web_Test"/);
		assert.ok(!html.includes('<span class="type">Task</span>'), '태스크 상자에 종류가 겹쳐 나옴');
		assert.ok(!html.includes('<script>'), '제목의 기호가 그대로 들어감');
	},
	'흐름도 : 두 모양이 같은 이벤트를 그리고, 모르는 설정값이면 간단한 모양'() {
		const awx = parseAwx(SAMPLE.replace('시험 종료', '&lt;script&gt;'));
		const [simple, studio] = ['simple', 'studio'].map((style) => renderFlow(awx, style));
		const count = (html, pattern) => html.match(pattern).length;
		for (const pattern of [/<div class="node|<details class="group/g, /data-id=/g, /class="arrow"/g, /class="gap"/g, /data-code=/g, /data-task=/g]) {
			assert.strictEqual(count(studio, pattern), count(simple, pattern));
		}
		assert.match(studio, /<svg /);
		assert.match(studio, /<summary>Else<span class="fold"[^>]*><\/span><\/summary><div class="lane"><div class="empty">/);
		assert.ok(!simple.includes('<svg ') && !studio.includes('<script>'));
		assert.strictEqual(renderFlow(awx, 'constructor'), simple);
		assert.strictEqual(renderFlow(awx), simple);
		assert.match(renderPage(studio, { source: 's', style: 'studio', toUri: (name) => name }), /href="flow-studio.css"[\s\S]*data-style="studio"/);
	},
	'속성 : Studio 이름, 공통 속성 구분, 빈 속성, 긴 값 풀기'() {
		const awx = parseAwx(SAMPLE.replace('<KeyInput ID="key-1" Y="10"', '<KeyInput ID="key-1" Index="7" Y="10" BeforeWaitTime="500" OriginSelector="원본" TypeOption="Software" SelectorVariable="" Selector="&lt;?xml version=\'1.0\'?&gt;&lt;root&gt;&lt;app/&gt;&lt;/root&gt;" JavaScript="dmFyIGE7" ErrorPropertyContent="이름 없음"'));
		const view = describeEvent(findEvent(awx.events, 'key-1'));
		assert.deepStrictEqual([view.index, view.type, view.title, view.error], ['7', 'Key Input', '키 입력', '이름 없음']);
		assert.deepStrictEqual(view.sections, [
			{ label: '속성', rows: [{ name: 'Option', value: 'Software' }, { name: 'Selector', value: "<?xml version='1.0'?>\n<root>\n<app/>\n</root>" }, { name: 'Script', value: 'var a;' }, { name: 'Origin Selector', value: '원본' }] },
			{ label: '공통', rows: [{ name: 'Before Wait Time', value: '500' }, { name: 'Title Name', value: '키 입력' }, { name: 'Disable', value: 'True' }] }
		]);
		assert.deepStrictEqual(view.empty, ['Selector Variable']);
	},
	'속성 : 태스크 상자와 Call Task가 넘기는 Input / Output'() {
		const variable = (name, scope, target, value) => `<InputOutputVariable Name="${name}" Type="String" Scope="${scope}" Target="${target}">${value}</InputOutputVariable>`;
		const awx = parseAwx(SAMPLE
			.replace('</List>', `</List><InputOutputVariables>${variable('str_In_A', 'Input', 'box', 'str_A')}${variable('str_Out_B', 'Output', 'box', '')}${variable('str_In_C', 'Input', 'other', 'x')}</InputOutputVariables>`)
			.replace('<MaxmizeWindow ID="alone" Y="50" />', `<CallTask ID="alone" Y="50" TaskName="T.awx"><InputOutputVariables>${variable('str_In_LoginPW', 'Input', 'alone', '"abc"')}${variable('str_In_UserPW', 'Input', 'alone', 'str_PW')}</InputOutputVariables></CallTask>`));
		const sectionsOf = (id) => describeEvent(findEvent(awx.events, id)).sections.filter((section) => /put/.test(section.label));
		assert.deepStrictEqual(sectionsOf('box'), [
			{ label: 'Input', rows: [{ name: 'str_In_A', type: 'String', value: 'str_A' }] },
			{ label: 'Output', rows: [{ name: 'str_Out_B', type: 'String', value: '(비어 있음)' }] }
		]);
		assert.deepStrictEqual(sectionsOf('alone')[0].rows.map((row) => row.value), ['●●●●●●', 'str_PW']);
	},
	'속성 : 직접 적은 비밀번호는 가리고 변수 이름은 보여줌'() {
		const valueOf = (attrs) => describeEvent(findEvent(parseAwx(SAMPLE.replace('<KeyInput ID="key-1"', () => `<KeyInput ID="key-1" ${attrs}`)).events, 'key-1')).sections[0].rows[0].value;
		assert.strictEqual(valueOf('Input="&quot;abc&quot;" IsPassword="True"'), '●●●●●●');
		assert.strictEqual(valueOf('Input="str_PW" IsPassword="True"'), 'str_PW');
		assert.strictEqual(valueOf('Input="&quot;abc&quot;" IsPassword="false"'), '"abc"');
		assert.strictEqual(valueOf('ReadPassword="&quot;abc&quot;"'), '●●●●●●');
		for (const name of ['str_In_Pwd', 'str_Passwd', 'str_LoginPW2', 'str_PasswordOld', 'str_ClientSecretValue', '비밀번호']) {
			assert.strictEqual(valueOf(`${name}="&quot;abc&quot;"`), '●●●●●●', name);
			assert.strictEqual(valueOf(`${name}="str_Value"`), 'str_Value', name);
		}
		assert.strictEqual(valueOf('ReadPassword="$&quot;abc&quot;"'), '●●●●●●');
	},
	'안에 이벤트를 넣을 수 없는 Continue는 묶음으로 보지 않음'() {
		const events = parseAwx(SAMPLE.replace('<MaxmizeWindow ID="alone"', '<Continue ID="alone" IsCollapsed="false"').replace('<Task ID="box"', '<HBrowserScope ID="box"')).events;
		assert.strictEqual(findEvent(events, 'alone').isGroup, false);
		assert.strictEqual(findEvent(events, 'try-1').isGroup, true);
		assert.strictEqual(findEvent(events, 'box').type, 'HBrowser Scope');
	},
	'제목이 없으면 조건이나 코드의 첫 줄을 보여줌'() {
		const awx = parseAwx(SAMPLE.replace('TitleName="시험 결과"', 'Condition="a &gt; 1"').replace('TitleName="(웹) 시험 코드"', ''));
		assert.strictEqual(findEvent(awx.events, 'if-1').caption, 'a > 1');
		assert.strictEqual(findEvent(awx.events, 'code-1').caption, 'if (a < 1 && b > 2)');
	},
	'메모(Comment)는 제목을 보여주고, 연결 안 됨으로 보지 않음'() {
		const noteOf = (attrs) => findEvent(parseAwx(SAMPLE.replace('<MaxmizeWindow ID="alone"', `<Comment ID="alone" ${attrs}`)).events, 'alone');
		const note = noteOf('Name="확인할 것" Description="첫 줄&#xD;&#xA;둘째 줄"');
		assert.deepStrictEqual([note.type, note.title, note.caption, note.linked, note.follows], ['Comment', '확인할 것', '확인할 것', true, false]);
		assert.strictEqual(noteOf('Name="" Description="첫 줄&#xD;&#xA;둘째 줄"').caption, '첫 줄');
	},
	'번호가 겹친 이벤트도 빠지지 않고, 각각의 내용을 찾음'() {
		const awx = parseAwx(SAMPLE.replace('<MaxmizeWindow ID="alone" Y="50" />', '<CodeExpression ID="same" Y="50" CodeExpression="1" /><CodeExpression ID="same" Y="51" CodeExpression="2" />').replace('ID="key-1" Y="10"', 'ID="same" Y="10"'));
		const ids = [...renderFlow(awx).matchAll(/data-id="([^"]*)"/g)].map((match) => match[1]);
		assert.strictEqual(ids.length, 10);
		assert.strictEqual(new Set(ids).size, 10);
		const same = ids.filter((id) => id.startsWith('same')).map((id) => findEvent(awx.events, id));
		assert.deepStrictEqual(same.map((event) => event.code).sort(), ['1', '2', undefined]);
	},
	'빈칸뿐인 제목은 없는 것으로 보고, True와 true를 같게 봄'() {
		const awx = parseAwx(SAMPLE.replace('<MaxmizeWindow ID="alone"', '<MaxmizeWindow ID="alone" TitleName="  "').replace('<TryCatch ID="try-1"', '<TryCatch ID="try-1" IsCollapsed="True"'));
		assert.strictEqual(findEvent(awx.events, 'alone').title, 'Maximize Window');
		assert.strictEqual(findEvent(awx.events, 'try-1').collapsed, true);
	},
	'잘못된 파일은 줄 번호와 함께 알림'() {
		assert.throws(() => parseXml('<a>\n<b>\n</a>'), /3번째 줄.*짝이 맞지/);
		assert.throws(() => parseXml('<a>\n<b x="1>'), /2번째 줄.*속성/);
		assert.throws(() => parseXml('<a><b></b>'), /닫히지/);
		assert.throws(() => parseXml(''), /비어/);
		assert.throws(() => parseAwx('<a></a>'), /A\.Works 태스크 파일이 아닙니다/);
	},
	'서로 이어진 연결선이 있어도 멈추지 않음'() {
		const loop = SAMPLE.replace('Source="try-1" Target="log-end"', 'Source="try-1" Target="code-1"');
		assert.strictEqual(parseAwx(loop).events.length, 5);
	},
	'새 프로젝트 : 빈 프로젝트를 만들고, 만든 것을 다시 읽음'() {
		withTempFolder((root) => {
			const project = createProject(root, ' 새 업무 ');
			assert.deepStrictEqual(project, { name: '새 업무', folder: path.join(root, '새 업무') });
			assert.deepStrictEqual(fs.readdirSync(project.folder).sort(), ['.Resource', 'process.json', '새 업무.awx']);
			assert.deepStrictEqual(listProjects(root), [project]);
			const [start, ...tasks] = listAwxFiles(project.folder);
			assert.deepStrictEqual([start.name, start.isProcess, tasks.length], ['새 업무', true, 0]);
			assert.deepStrictEqual(readAwx(start.file), { kind: 'Process', version: '3.1.0.0', events: [] });
			for (const file of ['process.json', '새 업무.awx']) {
				const text = fs.readFileSync(path.join(project.folder, file), 'utf8');
				assert.ok(text.startsWith('\uFEFF') && !/[^\r]\n/.test(text), `${file} : BOM과 CRLF가 있어야 함`);
			}
			const readID = (folder) => JSON.parse(fs.readFileSync(path.join(folder, 'process.json'), 'utf8').slice(1)).id;
			assert.match(readID(project.folder), /^[a-z]{8}(-[a-z]{4}){3}-[a-z]{12}$/);
			assert.notStrictEqual(readID(createProject(root, '둘째').folder), readID(project.folder));
		});
	},
	'새 프로젝트 : 이미 있는 폴더, 다른 프로젝트 안, 잘못된 이름이면 만들지 않음'() {
		withTempFolder((root) => {
			fs.mkdirSync(path.join(root, 'Work'));
			fs.writeFileSync(path.join(root, 'Work', '메모.txt'), '그대로');
			assert.throws(() => createProject(root, 'work'), /이미 있습니다/);
			assert.deepStrictEqual(fs.readdirSync(path.join(root, 'Work')), ['메모.txt']);

			const { folder } = createProject(root, '바깥');
			assert.throws(() => createProject(path.join(folder, '.Resource'), '안쪽'), /다른 프로젝트 안에는/);
			for (const name of ['', '  ', 'a/b', '..\\밖', 'a:b', '.숨김', '끝.', 'NUL', 'com1.x']) {
				assert.notStrictEqual(checkProjectName(name), '', name);
				assert.throws(() => createProject(root, name), undefined, name);
			}
			assert.strictEqual(checkProjectName('Task_주문 처리 (2)'), '');
			assert.deepStrictEqual(fs.readdirSync(root).sort(), ['Work', '바깥']);
		});
	},
	'프로젝트와 태스크 목록'() {
		const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aworks-viewer-'));
		try {
			const folder = path.join(root, '시험');
			fs.mkdirSync(path.join(folder, 'T_A'), { recursive: true });
			fs.mkdirSync(path.join(root, '다른 폴더'));
			fs.writeFileSync(path.join(folder, 'process.json'), '\uFEFF' + JSON.stringify({ name: '시험', fileList: ['T_A\\T_A.awx', 'T_A\\T_A.awx', 'T_B\\T_B.awx'] }));
			fs.writeFileSync(path.join(folder, 'T_A', 'T_A.awx'), SAMPLE);
			assert.deepStrictEqual(listProjects(root), [{ name: '시험', folder }]);
			assert.deepStrictEqual(listProjects(folder), [{ name: '시험', folder }]);
			assert.deepStrictEqual(listProjects(path.join(root, '없음')), []);
			const files = listAwxFiles(folder);
			assert.deepStrictEqual(files.map((f) => f.name), ['시험', 'T_A', 'T_B']);
			assert.strictEqual(readAwx(files[1].file).events.length, 5);
			assert.throws(() => readAwx(files[2].file), /파일이 없습니다/);

			fs.writeFileSync(path.join(folder, 'process.json'), JSON.stringify({ name: '시험', fileList: ['시험.awx', 'T_A\\T_A.awx', 't_a\\t_a.awx'] }));
			assert.deepStrictEqual(listAwxFiles(folder).map((f) => f.name), ['시험', 'T_A'], '같은 파일은 한 번만 나와야 함');
			fs.writeFileSync(path.join(folder, 'process.json'), '');
			assert.throws(() => listAwxFiles(folder), /process\.json을 읽을 수 없습니다/);

			fs.mkdirSync(path.join(root, '모음'));
			fs.symlinkSync(folder, path.join(root, '모음', '이은 폴더'), 'junction');
			assert.deepStrictEqual(listProjects(path.join(root, '모음')).map((p) => p.name), ['이은 폴더']);
		} finally {
			fs.rmSync(root, { recursive: true, force: true });
		}
	}
};

let failed = 0;
for (const [name, run] of Object.entries(tests)) {
	try {
		run();
		console.log(`통과 : ${name}`);
	} catch (error) {
		failed++;
		console.log(`실패 : ${name}\n${error.stack}`);
	}
}
console.log(failed === 0 ? '모두 통과' : `${failed}개 실패`);
process.exitCode = failed === 0 ? 0 : 1;
