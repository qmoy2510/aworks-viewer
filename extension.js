'use strict';
// A.Works 프로젝트를 왼쪽 목록에 보여주고, 코드를 읽기 전용 화면으로 연다. 빈 프로젝트도 만들 수 있다.

const fs = require('fs');
const os = require('os');
const path = require('path');
const vscode = require('vscode');
const { findEvent } = require('./src/awxParser');
const { checkProjectName, createProject } = require('./src/createProject');
const escapeHtml = require('./src/escapeHtml');
const { renderFlow, renderPage } = require('./src/flowHtml');
const { isProject, listProjects, listAwxFiles, readAwx } = require('./src/projects');
const { describeEvent } = require('./src/properties');

const CODE_SCHEME = 'aworks-code';
const EVENT_ICONS = {
	'Code Expression': 'code', 'Write Log': 'output', 'Task': 'list-tree', 'Call Task': 'list-tree', 'If': 'git-branch',
	'For': 'sync', 'While': 'sync', 'Retry': 'sync', 'Try Catch': 'shield', 'Block': 'package'
};

// VS Code에서 연 폴더 안의 프로젝트만 보여준다. 프로젝트 폴더나 프로젝트가 모여 있는 폴더를 열었을 때 나온다.
function listOpenedProjects() {
	const projects = (vscode.workspace.workspaceFolders ?? [])
		.filter((folder) => folder.uri.scheme === 'file')
		.flatMap((folder) => listProjects(folder.uri.fsPath));
	return [...new Map(projects.map((project) => [project.folder.toLowerCase(), project])).values()];
}

// 목록에 영향을 주는 파일인지 본다. 프로젝트 폴더를 통째로 옮기거나 지우면 안에 든 파일의 신호는 오지 않으므로, 연 폴더 바로 아래의 것도 본다.
function isProjectPath({ fsPath }) {
	return /[\\/]process\.json$|\.awx$/i.test(fsPath)
		|| (vscode.workspace.workspaceFolders ?? []).some((folder) => path.relative(folder.uri.fsPath, fsPath) === path.basename(fsPath));
}

function createProjectRows() {
	const projects = listOpenedProjects();
	return projects.map((project) => createProjectRow(project, projects.length === 1));
}

// 목록의 각 줄은 { id, item, load } 이다. load는 펼칠 때 아래 줄을 만든다.
function createRow(id, label, icon, options = {}) {
	const { Collapsed, Expanded, None } = vscode.TreeItemCollapsibleState;
	const item = new vscode.TreeItem(label, !options.load ? None : options.expanded ? Expanded : Collapsed);
	item.id = id;
	item.iconPath = new vscode.ThemeIcon(icon);
	item.description = options.description;
	item.tooltip = options.tooltip;
	item.command = options.command;
	return { id, item, load: options.load };
}

function createProjectRow(project, expanded) {
	return createRow(project.folder, project.name, 'project', {
		expanded,
		tooltip: project.folder,
		load: () => listAwxFiles(project.folder).map((awx) => createAwxRow(project, awx))
	});
}

function createAwxRow(project, awx) {
	return createRow(awx.file, awx.name, awx.isProcess ? 'play-circle' : 'list-tree', {
		description: awx.isProcess ? '시작 프로세스' : undefined,
		tooltip: awx.file,
		command: { command: 'aworksViewer.openFlow', title: '흐름도 보기', arguments: [{ project, awx }] },
		load: () => createEventRows(awx.file, readAwx(awx.file).events, { project, awx })
	});
}

function createEventRows(parentID, events, source) {
	return events.map((event) => {
		const id = `${parentID}/${event.id}`;
		const notes = [event.type, event.linked ? '' : '연결 안 됨', event.disabled ? '사용 안 함' : ''].filter(Boolean);
		return createRow(id, event.title, EVENT_ICONS[event.type] ?? 'circle-small', {
			description: notes.join(' · '),
			tooltip: [event.title, event.type, event.description].filter(Boolean).join('\n'),
			command: event.code === undefined ? undefined : {
				command: 'aworksViewer.openCode', title: '코드 보기', arguments: [createCodeUri(source, event)]
			},
			load: event.groups.length === 0 ? undefined : () => createGroupRows(id, event.groups, source)
		});
	});
}

function createGroupRows(parentID, groups, source) {
	return groups.flatMap((group, index) => {
		const id = `${parentID}/${index}`;
		if (!group.label) {
			return createEventRows(id, group.events, source);
		}
		return [createRow(id, group.label, 'symbol-namespace', { expanded: true, load: () => createEventRows(id, group.events, source) })];
	});
}

// 실제 파일이 아니라 읽기 전용 화면의 주소를 만든다.
// C# 파일(.cs)로 열면 C# Dev Kit이 켜지므로, 주소 맨 앞의 이름으로 전용 언어(aworks-csharp)를 적용한다. (package.json의 languages)
function createCodeUri({ project, awx }, event) {
	const title = event.title.replace(/[\\/:*?"<>|]/g, '_');
	return vscode.Uri.from({
		scheme: CODE_SCHEME,
		path: `/A.Works 코드/${project.name}/${awx.name}/${title}`,
		query: JSON.stringify({ file: awx.file, id: event.id })
	});
}

function readCode(uri) {
	try {
		const { file, id } = JSON.parse(uri.query);
		const event = findEvent(readAwx(file).events, id);
		return event?.code ?? '// 이벤트를 찾을 수 없습니다. 지워졌거나 새로 만들어졌을 수 있으니 목록에서 다시 열어 주세요.';
	} catch (error) {
		return `// 코드를 읽을 수 없습니다 : ${error.message}`;
	}
}

// 흐름도 화면을 관리한다. 태스크마다 탭을 하나씩 열고, 이미 열려 있으면 그 탭으로 옮긴다.
function createFlowPanels(extensionUri) {
	const panels = new Map();
	// 같은 파일이라도 드라이브 글자가 C:와 c:로 다르게 올 수 있어 소문자로 맞춘다.
	const keyOf = (awx) => awx.file.toLowerCase();
	const media = vscode.Uri.joinPath(extensionUri, 'media');

	const draw = (panel, awx) => {
		const toUri = (name) => panel.webview.asWebviewUri(vscode.Uri.joinPath(media, name)).toString();
		const style = vscode.workspace.getConfiguration('aworksViewer').get('flowStyle');
		let body;
		try {
			body = renderFlow(readAwx(awx.file), style);
		} catch (error) {
			body = `<div class="error">흐름도를 그릴 수 없습니다.<br>${escapeHtml(error.message)}</div>`;
		}
		panel.webview.html = renderPage(body, { source: panel.webview.cspSource, style, toUri });
	};

	const onMessage = (source, message, panel) => {
		if (message.type === 'select') {
			const event = findEvent(readAwx(source.awx.file).events, message.id);
			return panel.webview.postMessage({ type: 'properties', id: message.id, view: event && describeEvent(event) });
		}
		if (message.type === 'code') {
			const event = findEvent(readAwx(source.awx.file).events, message.id);
			return event && vscode.window.showTextDocument(createCodeUri(source, event), { viewColumn: vscode.ViewColumn.Beside, preview: true, preserveFocus: true });
		}
		const awx = listAwxFiles(source.project.folder).find((item) => item.name.toLowerCase() === message.name.toLowerCase());
		return awx ? open({ project: source.project, awx }) : vscode.window.showInformationMessage(`이 프로젝트의 태스크 목록에 없습니다 : ${message.name}`);
	};

	const open = (source) => {
		const opened = panels.get(keyOf(source.awx));
		if (opened) {
			opened.panel.reveal();
			return;
		}
		const panel = vscode.window.createWebviewPanel('aworksViewer.flow', source.awx.name, vscode.ViewColumn.One, {
			enableScripts: true, retainContextWhenHidden: true, localResourceRoots: [media]
		});
		panels.set(keyOf(source.awx), { panel, awx: source.awx });
		panel.onDidDispose(() => panels.delete(keyOf(source.awx)));
		panel.webview.onDidReceiveMessage((message) => {
			try {
				return onMessage(source, message, panel);
			} catch (error) {
				// 속성을 못 읽은 것은 흐름도 화면에 이미 나오므로, 더블클릭했을 때만 알린다.
				return message.type === 'select' ? undefined : vscode.window.showErrorMessage(`열 수 없습니다. ${error.message}`);
			}
		});
		draw(panel, source.awx);
	};

	// 속성만 바뀌면 흐름도 모양은 그대로라 다시 그려지지 않는다. 그래서 열려 있는 속성 창에도 따로 알린다.
	const refresh = () => panels.forEach(({ panel, awx }) => {
		draw(panel, awx);
		panel.webview.postMessage({ type: 'changed' });
	});

	return { open, panels, refresh };
}

// 새 프로젝트를 둘 만한 폴더 : Studio가 쓰는 폴더, 지금 연 폴더 (프로젝트를 열었으면 그 프로젝트가 있는 폴더)
function listPlaces() {
	const { OneDrive: oneDrive } = process.env;
	const documents = [path.join(os.homedir(), 'Documents'), ...(oneDrive ? [path.join(oneDrive, 'Documents'), path.join(oneDrive, '문서')] : [])];
	const studio = documents.map((folder) => path.join(folder, 'aworks', 'RPAXmlData')).filter((folder) => fs.existsSync(folder));
	const opened = (vscode.workspace.workspaceFolders ?? []).filter((folder) => folder.uri.scheme === 'file')
		.map(({ uri }) => isProject(uri.fsPath) ? { folder: path.dirname(uri.fsPath), note: '지금 연 프로젝트가 있는 폴더' } : { folder: uri.fsPath, note: '지금 연 폴더' });
	const places = [...opened, ...studio.map((folder) => ({ folder, note: 'Studio 프로젝트 폴더' }))];
	// 같은 폴더는 한 번만, Studio 폴더를 맨 위에 보여준다.
	return [...new Map(places.map((place) => [place.folder.toLowerCase(), place])).values()].sort((a, b) => studio.includes(b.folder) - studio.includes(a.folder));
}

async function askNewProject() {
	const title = '새 A.Works 프로젝트';
	const name = await vscode.window.showInputBox({ title, prompt: '프로젝트 이름을 적고 Enter를 누르세요.', validateInput: (value) => value && checkProjectName(value) });
	if (!name) {
		return undefined;
	}
	const places = listPlaces().map(({ folder, note }) => ({ label: folder, description: note, folder }));
	const place = await vscode.window.showQuickPick([...places, { label: '다른 폴더 고르기...' }], { title, placeHolder: `"${name.trim()}" 폴더를 만들 곳` });
	const parent = place && (place.folder ?? (await vscode.window.showOpenDialog({ title: '프로젝트를 만들 곳', openLabel: '여기에 만들기', canSelectFiles: false, canSelectFolders: true }))?.[0].fsPath);
	return parent && createProject(parent, name);
}

function activate(context) {
	const treeChanged = new vscode.EventEmitter();
	const codeChanged = new vscode.EventEmitter();
	const flow = createFlowPanels(context.extensionUri);

	const tree = {
		onDidChangeTreeData: treeChanged.event,
		getTreeItem: (row) => row.item,
		getChildren: (row) => {
			const parentID = row?.id ?? '';
			try {
				return row ? row.load() : createProjectRows();
			} catch (error) {
				return [createRow(`${parentID}/error`, '읽을 수 없음', 'error', { description: error.message, tooltip: error.message })];
			}
		}
	};

	// 목록과 함께, 열려 있는 흐름도와 코드 화면도 파일에서 다시 읽는다.
	const refresh = () => {
		treeChanged.fire();
		flow.refresh();
		vscode.workspace.textDocuments.filter((document) => document.uri.scheme === CODE_SCHEME).forEach((document) => codeChanged.fire(document.uri));
	};

	// Studio나 AI가 파일을 고치면 저절로 다시 읽는다. 한 번 저장해도 신호가 여러 번 오므로 모아서 한 번만 읽는다.
	let timer;
	const refreshSoon = (uri) => {
		if (isProjectPath(uri)) {
			clearTimeout(timer);
			timer = setTimeout(refresh, 300);
		}
	};
	const editWatcher = vscode.workspace.createFileSystemWatcher('**/{process.json,*.awx}', true, false, true);
	const listWatcher = vscode.workspace.createFileSystemWatcher('**', false, true, false);

	const addProject = async () => {
		let project;
		try {
			project = await askNewProject();
		} catch (error) {
			vscode.window.showErrorMessage(`프로젝트를 만들지 못했습니다. ${error.message}`);
		}
		if (!project) {
			return;
		}
		refresh();
		flow.open({ project, awx: listAwxFiles(project.folder)[0] });

		// 연 폴더 밖에 만들었으면 목록에 나오지 않으므로 여는 버튼을 함께 보여준다.
		const isListed = listOpenedProjects().some((item) => item.folder.toLowerCase() === project.folder.toLowerCase());
		const answer = await vscode.window.showInformationMessage(`프로젝트를 만들었습니다 : ${project.folder}`, ...(isListed ? [] : ['새 창에서 열기']));
		if (answer) {
			vscode.commands.executeCommand('vscode.openFolder', vscode.Uri.file(project.folder), { forceNewWindow: true });
		}
	};

	context.subscriptions.push(
		treeChanged, codeChanged, editWatcher, listWatcher, { dispose: () => clearTimeout(timer) },
		editWatcher.onDidChange(refreshSoon), listWatcher.onDidCreate(refreshSoon), listWatcher.onDidDelete(refreshSoon),
		vscode.window.registerTreeDataProvider('aworksViewer.projects', tree),
		vscode.workspace.onDidChangeWorkspaceFolders(refresh),
		vscode.workspace.onDidChangeConfiguration((event) => event.affectsConfiguration('aworksViewer.flowStyle') && flow.refresh()),
		vscode.workspace.registerTextDocumentContentProvider(CODE_SCHEME, { onDidChange: codeChanged.event, provideTextDocumentContent: readCode }),
		vscode.commands.registerCommand('aworksViewer.refresh', refresh),
		vscode.commands.registerCommand('aworksViewer.createProject', addProject),
		vscode.commands.registerCommand('aworksViewer.openFlow', flow.open),
		vscode.commands.registerCommand('aworksViewer.openCode', (uri) => vscode.window.showTextDocument(uri, { preview: true }))
	);

	// A.Works 프로젝트 폴더를 열었으면 아이콘을 누르지 않아도 목록을 보여준다.
	if (listOpenedProjects().length > 0) {
		vscode.commands.executeCommand('workbench.view.extension.aworksViewer');
	}
	return { tree, flow };
}

module.exports = { activate };
