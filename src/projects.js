'use strict';
// 프로젝트 폴더에서 process.json을 읽어 프로젝트와 태스크 파일 목록을 만든다. 읽기만 한다.

const fs = require('fs');
const path = require('path');
const { parseAwx } = require('./awxParser');

function readText(file) {
	return fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
}

function isProject(folder) {
	return fs.existsSync(path.join(folder, 'process.json'));
}

// 프로젝트가 모여 있는 폴더와 프로젝트 폴더 하나를 모두 받을 수 있다.
function listProjects(root) {
	if (!fs.existsSync(root)) {
		return [];
	}
	if (isProject(root)) {
		return [{ name: path.basename(root), folder: root }];
	}
	return fs.readdirSync(root, { withFileTypes: true })
		.filter((entry) => entry.isDirectory() && isProject(path.join(root, entry.name)))
		.map((entry) => ({ name: entry.name, folder: path.join(root, entry.name) }))
		.sort((a, b) => a.name.localeCompare(b.name, 'ko'));
}

// 시작 프로세스를 맨 앞에 두고, 태스크는 process.json의 fileList 순서대로 둔다.
function listAwxFiles(folder) {
	const info = JSON.parse(readText(path.join(folder, 'process.json')));
	const processName = info.name || path.basename(folder);
	const tasks = [].concat(info.fileList ?? []).map((file) => path.join(folder, ...file.split(/[\\/]/)));
	return [
		{ name: processName, file: path.join(folder, `${processName}.awx`), isProcess: true },
		...[...new Set(tasks)].map((file) => ({ name: path.basename(file, '.awx'), file, isProcess: false }))
	];
}

function readAwx(file) {
	if (!fs.existsSync(file)) {
		throw new Error(`파일이 없습니다 : ${file}`);
	}
	return parseAwx(readText(file));
}

module.exports = { isProject, listProjects, listAwxFiles, readAwx };
