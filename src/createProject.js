'use strict';
// 빈 A.Works 프로젝트를 새로 만든다. 확장에서 파일을 쓰는 곳은 여기뿐이며, 이미 있는 폴더와 파일은 건드리지 않는다.

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { isProject } = require('./projects');

// Studio에서 새로 만든 프로젝트와 같은 내용. 버전만 3.1 형식으로 적는다.
const EMPTY_PROCESS = `<?xml version="1.0" encoding="utf-8"?>
<Process>
  <Version>3.1.0.0</Version>
  <Description />
  <Type>PROCESS</Type>
  <Variables />
  <InputOutputVariables />
  <List Key="" IsCollapsed="false">
    <StartNodeID>Start</StartNodeID>
    <Nodes>
      <StartBlock ID="Start" Index="0" X="360" Y="100" HasBreakPoint="false" Compatibility="Normal" ErrorPropertyName="" ErrorPropertyContent="">
        <ClassExpression IsError="false">
          <ClassDefinitions />
        </ClassExpression>
        <ProcessOutput>
          <OutputVariables />
        </ProcessOutput>
      </StartBlock>
    </Nodes>
  </List>
  <Links />
  <Comments />
  <InvalidTaskList />
</Process>`;

function createInfo(name) {
	return {
		isBackup: false, userId: '', organization: '', fileList: [],
		resource: { resourcePath: '.Resource', files: [] },
		libraryFileList: [],
		taskGroupInfo: { taskGroups: [{ groupName: 'Default', fileList: [] }] },
		isUpload: false, type: 'PROCESS', name, id: createID(), version: null, comment: '', description: '', argument: []
	};
}

// Studio가 쓰는 번호 모양 : 영문 소문자 8-4-4-4-12자리
function createID() {
	return [8, 4, 4, 4, 12].map((length) => Array.from({ length }, () => String.fromCharCode(97 + crypto.randomInt(26))).join('')).join('-');
}

// 이름은 폴더와 파일 이름으로 그대로 쓰인다. 쓸 수 있으면 빈 글자를 돌려준다.
function checkProjectName(name) {
	if (!name.trim()) {
		return '이름을 적어 주세요.';
	}
	if (/[\\/:*?"<>|\u0000-\u001f]/.test(name)) {
		return '이름에 \\ / : * ? " < > | 는 쓸 수 없습니다.';
	}
	if (/^\.|\.$/.test(name.trim())) {
		return '이름의 처음과 끝에 점(.)을 쓸 수 없습니다.';
	}
	if (/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(name.trim())) {
		return 'Windows가 쓰는 이름이라 쓸 수 없습니다.';
	}
	return '';
}

function findProjectAbove(folder) {
	const above = path.dirname(folder);
	return isProject(folder) ? folder : above === folder ? undefined : findProjectAbove(above);
}

// parent 안에 프로젝트 폴더를 만들고 { name, folder } 를 돌려준다.
function createProject(parent, projectName) {
	const name = projectName.trim();
	const folder = path.join(parent, name);
	const outer = findProjectAbove(parent);
	const problem = checkProjectName(name)
		|| (outer && `다른 프로젝트 안에는 만들 수 없습니다 : ${outer}`)
		|| (fs.existsSync(folder) && `같은 이름의 폴더나 파일이 이미 있습니다 : ${folder}`);
	if (problem) {
		throw new Error(problem);
	}

	// 폴더가 그사이 생겼으면 mkdir이, 파일이 있으면 wx가 오류를 내므로 덮어쓰지 않는다.
	const write = (file, text) => fs.writeFileSync(path.join(folder, file), `\uFEFF${text.replace(/\n/g, '\r\n')}`, { flag: 'wx' });
	fs.mkdirSync(folder);
	fs.mkdirSync(path.join(folder, '.Resource'));
	write(`${name}.awx`, EMPTY_PROCESS);
	// process.json이 있어야 프로젝트로 보이므로 마지막에 쓴다.
	write('process.json', JSON.stringify(createInfo(name), null, 2));
	return { name, folder };
}

module.exports = { checkProjectName, createProject };
