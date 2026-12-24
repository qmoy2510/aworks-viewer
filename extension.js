'use strict';
// A.Works 프로젝트를 왼쪽 목록에 보여주고, 코드를 읽기 전용 화면으로 연다.

const vscode = require('vscode');
const { findEvent } = require('./src/awxParser');
const escapeHtml = require('./src/escapeHtml');
const { renderFlow, renderPage } = require('./src/flowHtml');
const { listProjects, listAwxFiles, readAwx } = require('./src/projects');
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
	return events.map((event, index) => {
		const id = `${parentID}/${index}:${event.id}`;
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
		return event?.code ?? '// 이벤트를 찾을 수 없습니다. Studio에서 지워졌을 수 있으니 목록을 새로 고쳐 주세요.';
	} catch (error) {
		return `// 코드를 읽을 수 없습니다 : ${error.message}`;
	}
}

// 흐름도 화면을 관리한다. 태스크마다 탭을 하나씩 열고, 이미 열려 있으면 그 탭으로 옮긴다.
function createFlowPanels(extensionUri) {
	const panels = new Map();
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
		const opened = panels.get(source.awx.file);
		if (opened) {
			opened.panel.reveal();
			return;
		}
		const panel = vscode.window.createWebviewPanel('aworksViewer.flow', source.awx.name, vscode.ViewColumn.One, {
			enableScripts: true, retainContextWhenHidden: true, localResourceRoots: [media]
		});
		panels.set(source.awx.file, { panel, awx: source.awx });
		panel.onDidDispose(() => panels.delete(source.awx.file));
		panel.webview.onDidReceiveMessage((message) => onMessage(source, message, panel));
		draw(panel, source.awx);
	};

	return { open, panels, refresh: () => panels.forEach(({ panel, awx }) => draw(panel, awx)) };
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

	context.subscriptions.push(
		treeChanged, codeChanged,
		vscode.window.registerTreeDataProvider('aworksViewer.projects', tree),
		vscode.workspace.onDidChangeWorkspaceFolders(refresh),
		vscode.workspace.onDidChangeConfiguration((event) => event.affectsConfiguration('aworksViewer.flowStyle') && flow.refresh()),
		vscode.workspace.registerTextDocumentContentProvider(CODE_SCHEME, { onDidChange: codeChanged.event, provideTextDocumentContent: readCode }),
		vscode.commands.registerCommand('aworksViewer.refresh', refresh),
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
