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
	return fs.readdirSync(root)
		.filter((name) => isProject(path.join(root, name)))
		.map((name) => ({ name, folder: path.join(root, name) }))
		.sort((a, b) => a.name.localeCompare(b.name, 'ko'));
}

function readInfo(folder) {
	try {
		return JSON.parse(readText(path.join(folder, 'process.json')));
	} catch (error) {
		throw new Error(`process.json을 읽을 수 없습니다 : ${error.message}`);
	}
}

// 시작 프로세스를 맨 앞에 두고, 태스크는 process.json의 fileList 순서대로 둔다. 같은 파일이 두 번 적혀 있으면 한 번만 넣는다.
function listAwxFiles(folder) {
	const info = readInfo(folder);
	const processName = info.name || path.basename(folder);
	const tasks = [].concat(info.fileList ?? []).map((file) => path.join(folder, ...file.split(/[\\/]/)));
	const files = [
		{ name: processName, file: path.join(folder, `${processName}.awx`), isProcess: true },
		...tasks.map((file) => ({ name: path.basename(file, '.awx'), file, isProcess: false }))
	];
	const keys = files.map(({ file }) => file.toLowerCase());
	return files.filter((item, index) => keys.indexOf(keys[index]) === index);
}

function readAwx(file) {
	if (!fs.existsSync(file)) {
		throw new Error(`파일이 없습니다 : ${file}`);
	}
	return parseAwx(readText(file));
}

module.exports = { isProject, listProjects, listAwxFiles, readAwx };
