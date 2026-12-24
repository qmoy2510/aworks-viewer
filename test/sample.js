'use strict';
// 시험에 쓰는 가상 프로젝트. 실제 업무 프로젝트의 내용은 넣지 않는다.

const fs = require('fs');
const path = require('path');

const node = (name, attrs, inner = '') => `<${name} ${Object.entries(attrs).map(([key, value]) => `${key}="${value}"`).join(' ')}>${inner}</${name}>`;
const loop = (startID, inner) => `<StartNodeID>${startID}</StartNodeID><Nodes>${inner}</Nodes>`;
const link = (source, target) => node('Link', { Source: source, Target: target });
const common = { IsContinueRun: 'false', IsDisable: 'false', BeforeWaitTime: '500', AfterWaitTime: '0' };

function toFile(kind, nodes, links, parameters = '') {
	return `\uFEFF<?xml version="1.0" encoding="utf-8"?>\n<${kind}><Version>3.1.0.0</Version><InputOutputVariables>${parameters}</InputOutputVariables><List>${loop('Start', nodes)}</List><Links>${links}</Links></${kind}>`;
}

const PROCESS = toFile('Process', [
	node('StartBlock', { ID: 'Start', Index: 0, X: 360, Y: 100 }),
	node('WriteLog', { ID: 'log-1', Index: 1, X: 360, Y: 170, TitleName: '시험 시작', Message: '&quot;시험 시작&quot;', Description: '', ...common }),
	node('CodeExpression', { ID: 'code-1', Index: 2, X: 360, Y: 274, TitleName: '변수 초기화', CodeExpression: 'int_Count = 0;&#xD;&#xA;str_Name = &quot;가&quot;;', ...common }),
	node('If', { ID: 'if-1', Index: 3, X: 360, Y: 378, TitleName: '건수 확인', IsCollapsed: 'false', Condition: 'int_Count == 0', IsDisable: 'false' },
		`<Then>${loop('task-1', node('Task', { ID: 'task-1', Index: 4, X: 220, Y: 470, FileName: 'Task_Sample_Read.awx', RelativeFilePath: 'Task_Sample_Read\\Task_Sample_Read.awx', IsShared: 'false' }))}</Then><Else><StartNodeID /><Nodes /></Else>`)
].join(''), link('Start', 'log-1') + link('log-1', 'code-1') + link('code-1', 'if-1') + link('GroupStart', 'task-1'),
node('InputOutputVariable', { ID: 'v-1', Name: 'str_In_Name', Type: 'String', Scope: 'Input', Target: 'task-1' }, 'str_Name'));

const TASK = toFile('Task', [
	node('StartBlock', { ID: 'Start', Index: 0, X: 360, Y: 100 }),
	node('KeyInput', { ID: 'key-1', Index: 1, X: 360, Y: 170, TitleName: '키 입력', Input: '[enter]', TypeOption: 'Software', ...common })
].join(''), link('Start', 'key-1'));

// root 아래에 프로젝트 폴더를 만들고 그 경로를 돌려준다.
function createSampleProject(root) {
	const folder = path.join(root, '시험 프로젝트');
	fs.mkdirSync(path.join(folder, 'Task_Sample_Read'), { recursive: true });
	fs.writeFileSync(path.join(folder, 'process.json'), JSON.stringify({ name: '시험 프로젝트', fileList: ['Task_Sample_Read\\Task_Sample_Read.awx'] }));
	fs.writeFileSync(path.join(folder, '시험 프로젝트.awx'), PROCESS);
	fs.writeFileSync(path.join(folder, 'Task_Sample_Read', 'Task_Sample_Read.awx'), TASK);
	return folder;
}

module.exports = { createSampleProject };
