'use strict';
// A.Works 태스크 파일(.awx)을 읽어 이벤트 목록으로 바꾼다. 파일을 쓰는 코드는 없다.

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

// 묶음 이벤트의 안쪽 요소 이름과 화면에 보일 이름. 빈 값이면 단계를 나누지 않고 바로 아래에 보여준다.
const GROUP_LABELS = { Loop: '', Then: 'Then', Else: 'Else', Try: 'Try', Exception: 'Catch', Finally: 'Finally' };

function decodeEntities(text) {
	if (!text.includes('&')) {
		return text;
	}
	return text.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[a-z]+);/g, (whole, name) => {
		if (name.startsWith('#x')) {
			return String.fromCodePoint(parseInt(name.slice(2), 16));
		}
		if (name.startsWith('#')) {
			return String.fromCodePoint(parseInt(name.slice(1), 10));
		}
		return ENTITIES[name] ?? whole;
	});
}

// XML 글자를 { name, attrs, children, text } 나무로 바꾼다.
function parseXml(source) {
	const xml = source.replace(/^\uFEFF/, '');
	const root = { name: '', attrs: {}, children: [], text: '' };
	const stack = [root];
	let position = 0;

	const fail = (message, at) => {
		const line = xml.slice(0, at).split('\n').length;
		throw new Error(`XML 형식 오류 (${line}번째 줄) : ${message}`);
	};
	const skipTo = (mark, at) => {
		const end = xml.indexOf(mark, at);
		if (end < 0) {
			fail(`${mark} 가 없습니다.`, at);
		}
		return end;
	};

	while (position < xml.length) {
		const current = stack[stack.length - 1];
		const start = xml.indexOf('<', position);
		if (start < 0) {
			break;
		}
		if (start > position) {
			current.text += decodeEntities(xml.slice(position, start));
		}

		if (xml.startsWith('<!--', start)) {
			position = skipTo('-->', start) + 3;
		} else if (xml.startsWith('<![CDATA[', start)) {
			const end = skipTo(']]>', start);
			current.text += xml.slice(start + 9, end);
			position = end + 3;
		} else if (xml.startsWith('<?', start) || xml.startsWith('<!', start)) {
			position = skipTo('>', start) + 1;
		} else if (xml.startsWith('</', start)) {
			const end = skipTo('>', start);
			const name = xml.slice(start + 2, end).trim();
			if (stack.length === 1 || current.name !== name) {
				fail(`</${name}> 의 짝이 맞지 않습니다.`, start);
			}
			stack.pop();
			position = end + 1;
		} else {
			const nameMatch = matchAt(/<([^\s/>]+)/y, xml, start);
			if (!nameMatch) {
				fail('요소 이름이 없습니다.', start);
			}
			const node = { name: nameMatch[1], attrs: {}, children: [], text: '' };
			position = start + nameMatch[0].length;

			// 속성 값 안에는 > 가 들어갈 수 있으므로 따옴표 단위로 읽는다.
			let attr;
			while ((attr = matchAt(/\s+([^\s=/>]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/y, xml, position))) {
				node.attrs[attr[1]] = decodeEntities(attr[2] ?? attr[3]);
				position += attr[0].length;
			}
			const endMatch = matchAt(/\s*(\/?)>/y, xml, position);
			if (!endMatch) {
				fail(`<${node.name}> 의 속성을 읽을 수 없습니다.`, position);
			}
			position += endMatch[0].length;
			current.children.push(node);
			if (!endMatch[1]) {
				stack.push(node);
			}
		}
	}

	if (stack.length > 1) {
		fail(`<${stack[stack.length - 1].name}> 이 닫히지 않았습니다.`, xml.length);
	}
	if (root.children.length === 0) {
		fail('내용이 비어 있습니다.', 0);
	}
	return root.children[0];
}

function matchAt(pattern, text, index) {
	pattern.lastIndex = index;
	return pattern.exec(text);
}

function childOf(node, name) {
	return node.children.find((child) => child.name === name);
}

// CodeExpression → Code Expression, ExecuteJSScript → Execute JS Script
function toTypeLabel(name) {
	const label = name === 'MaxmizeWindow' ? 'MaximizeWindow' : name;
	if (label.startsWith('HBrowser')) {
		return label.replace(/^HBrowser(?=.)/, 'HBrowser ');
	}
	return label.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/([A-Z])([A-Z][a-z])/g, '$1 $2');
}

// 이벤트 목록을 담은 요소를 찾는다. Catch는 <Exception><Nodes><Nodes> 로 한 단계 더 들어가 있다.
function findContainer(node) {
	const nodes = childOf(node, 'Nodes');
	if (!nodes) {
		return undefined;
	}
	return childOf(nodes, 'Nodes') ? nodes : node;
}

function readGroups(eventNode, links) {
	const groups = [];
	for (const child of eventNode.children) {
		const container = findContainer(child);
		if (container) {
			const events = readEvents(container, links);
			if (events.length > 0) {
				groups.push({ label: GROUP_LABELS[child.name] ?? child.name, collapsed: isTrue(container.attrs.IsCollapsed), events });
			}
		} else {
			groups.push(...readGroups(child, links));
		}
	}
	return groups;
}

// 제목이 없는 이벤트는 조건, 코드, 로그 문구처럼 알아볼 수 있는 값의 첫 줄을 보여준다.
function readCaption(title, attrs, condition) {
	const text = [title, attrs.FileName, condition, attrs.CodeExpression, attrs.Message, attrs.TaskName, attrs.LibraryTaskName].find((value) => value?.trim());
	return (text ?? '').trim().split('\n')[0].trim().replace(/\.awx$/i, '');
}

// 태스크에 넘기는 값. Call Task와 Sub Task는 이벤트 안에, 시작 프로세스의 태스크 상자는 파일 맨 위에 적혀 있다.
function readParameters(node) {
	return (node?.children ?? []).map(({ attrs, text }) => ({
		name: attrs.Name ?? '', type: attrs.Type ?? '', direction: attrs.Scope ?? '', target: attrs.Target ?? '', value: text.trim()
	}));
}

function isTrue(value) {
	return (value ?? '').toLowerCase() === 'true';
}

// 번호가 겹친 이벤트도 따로 열 수 있게, 두 번째부터는 뒤에 순서를 붙인다.
function toUniqueID(id, used) {
	const count = (used.get(id) ?? 0) + 1;
	used.set(id, count);
	return count === 1 ? id : `${id} (${count})`;
}

function toEvent(node, links, previousID) {
	const type = toTypeLabel(node.name);
	// 메모(Comment)는 제목이 Name에 적혀 있고, 원래 선으로 잇지 않는다.
	const isNote = node.name === 'Comment';
	const titleName = (isNote ? node.attrs.Name || node.attrs.Description : node.attrs.TitleName)?.trim();
	const fileName = (node.attrs.FileName ?? '').replace(/\.awx$/i, '');
	const { Initializer: initializer, Condition: condition = '', Iterator: iterator } = node.attrs;
	const fullCondition = node.name === 'For' ? [initializer, condition, iterator].join('; ') : condition;
	const groups = readGroups(node, links);
	return {
		id: toUniqueID(node.attrs.ID, links.used),
		index: node.attrs.Index ?? '',
		type,
		title: titleName || fileName || type,
		caption: readCaption(titleName, node.attrs, fullCondition),
		description: node.attrs.Description ?? '',
		condition: fullCondition,
		callName: fileName || (node.attrs.TaskName ?? '').replace(/\.awx$/i, ''),
		isGroup: node.children.some(findContainer),
		collapsed: isTrue(node.attrs.IsCollapsed),
		follows: (links.next.get(previousID) ?? []).includes(node.attrs.ID),
		disabled: isTrue(node.attrs.IsDisable),
		linked: isNote || links.targets.has(node.attrs.ID),
		code: node.name === 'CodeExpression' ? node.attrs.CodeExpression ?? '' : undefined,
		attrs: node.attrs,
		fields: node.children.filter((child) => child.children.length === 0 && child.text.trim()).map((child) => ({ name: child.name, value: child.text.trim() })),
		parameters: [...readParameters(childOf(node, 'InputOutputVariables')), ...links.parameters.filter((item) => item.target === node.attrs.ID)],
		groups
	};
}

// 연결선을 따라 실행 순서대로 늘어놓는다. 연결되지 않은 이벤트는 화면 위치(Y) 순서로 뒤에 붙인다.
function readEvents(container, links) {
	const nodes = childOf(container, 'Nodes').children.filter((node) => node.attrs.ID !== undefined);
	const byID = new Map(nodes.map((node) => [node.attrs.ID, node]));
	const byPosition = [...nodes].sort((a, b) => Number(a.attrs.Y ?? 0) - Number(b.attrs.Y ?? 0));
	const startID = childOf(container, 'StartNodeID')?.text.trim();
	const groupStart = links.next.get('GroupStart') ?? [];

	const ordered = new Set();
	const follow = (firstID) => {
		const waiting = [firstID];
		while (waiting.length > 0) {
			const node = byID.get(waiting.shift());
			if (node && !ordered.has(node)) {
				ordered.add(node);
				waiting.unshift(...(links.next.get(node.attrs.ID) ?? []));
			}
		}
	};
	follow(startID);
	byPosition.filter((node) => groupStart.includes(node.attrs.ID)).forEach((node) => follow(node.attrs.ID));
	byPosition.forEach((node) => follow(node.attrs.ID));
	// 번호가 겹치면 위에서 하나만 찾으므로, 나머지도 빠지지 않게 붙인다.
	byPosition.forEach((node) => ordered.add(node));

	return [...ordered].map((node, index, all) => [node, all[index - 1]?.attrs.ID ?? 'GroupStart'])
		.filter(([node]) => node.name !== 'StartBlock')
		.map(([node, previousID]) => toEvent(node, links, previousID));
}

// .awx 글자를 { kind, version, events } 로 바꾼다.
function parseAwx(source) {
	const root = parseXml(source);
	const list = childOf(root, 'List');
	if (!list || !childOf(list, 'Nodes')) {
		throw new Error('A.Works 태스크 파일이 아닙니다. (List 요소 없음)');
	}

	const links = { next: new Map(), targets: new Set(), used: new Map(), parameters: readParameters(childOf(root, 'InputOutputVariables')) };
	for (const link of childOf(root, 'Links')?.children ?? []) {
		const { Source: source, Target: target } = link.attrs;
		links.next.set(source, [...(links.next.get(source) ?? []), target]);
		links.targets.add(target);
	}
	return { kind: root.name, version: childOf(root, 'Version')?.text.trim() ?? '', events: readEvents(list, links) };
}

function findEvent(events, id) {
	for (const event of events) {
		if (event.id === id) {
			return event;
		}
		for (const group of event.groups) {
			const found = findEvent(group.events, id);
			if (found) {
				return found;
			}
		}
	}
	return undefined;
}

module.exports = { parseXml, parseAwx, findEvent };
