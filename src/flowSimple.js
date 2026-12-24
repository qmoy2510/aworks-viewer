'use strict';
// 간단한 모양 : 번호, 종류, 제목만 있는 상자. 더블클릭으로 열 수 있는 상자에만 색을 넣는다.

const escapeHtml = require('./escapeHtml');

function countEvents(events) {
	return events.reduce((sum, event) => sum + 1 + event.groups.reduce((inner, group) => inner + countEvents(group.events), 0), 0);
}

// 번호, 종류, 제목을 한 줄로 이어 쓴다. 제목이 종류와 같으면 한 번만 쓰고, 태스크 상자는 이름만 쓴다.
function renderText(event) {
	const title = event.caption === event.type ? '' : event.caption;
	const notes = [event.linked ? '' : '연결 안 됨', event.disabled ? '사용 안 함' : ''].filter(Boolean);
	const type = event.type === 'Task' && title ? '' : ` <span class="type">${escapeHtml(event.type)}</span>`;
	return `<span class="no">${escapeHtml(event.index)}</span>${type}`
		+ notes.map((note) => ` <span class="note">${note}</span>`).join('')
		+ (title ? ` <span class="title">${escapeHtml(title)}</span>` : '');
}

function renderEvent(event, renderEvents) {
	const state = `${event.disabled ? ' off' : ''}${event.linked ? '' : ' alone'}`;
	const title = event.title === event.type ? event.caption : event.title;
	const tooltip = escapeHtml([event.type, title, event.description, event.condition && `조건 : ${event.condition}`].filter(Boolean).join('\n'));

	if (event.isGroup) {
		const groups = event.groups.filter((group) => group.events.length > 0);
		return `<details class="group${state}" data-id="${escapeHtml(event.id)}"${event.collapsed ? '' : ' open'}><summary title="${tooltip}"><span class="fold" title="접기 / 펼치기"></span>${renderText(event)} <span class="count">(${countEvents([event]) - 1}개)</span></summary><div class="lanes${event.type === 'If' ? ' side' : ''}">${renderLanes(groups, renderEvents)}</div></details>`;
	}
	const isCode = event.code !== undefined;
	const kind = isCode ? ' code' : event.callName ? ' call' : '';
	const action = isCode ? ` data-code="${escapeHtml(event.id)}" tabindex="0"` : event.callName ? ` data-task="${escapeHtml(event.callName)}" tabindex="0"` : '';
	return `<div class="node${kind}${state}" data-id="${escapeHtml(event.id)}"${action} title="${tooltip}">${renderText(event)}</div>`;
}

// 이벤트가 들어 있는 갈래만 보여준다. If의 Then과 Else는 나란히, 나머지는 위아래로 놓는다.
function renderLanes(groups, renderEvents) {
	if (groups.length === 0) {
		return '<div class="empty">비어 있음</div>';
	}
	return groups.map((group) => {
		const lane = `<div class="lane">${renderEvents(group.events)}</div>`;
		if (!group.label) {
			return lane;
		}
		return `<details class="section"${group.collapsed ? '' : ' open'}><summary><span class="fold" title="접기 / 펼치기"></span>${escapeHtml(group.label)} <span class="count">(${countEvents(group.events)}개)</span></summary>${lane}</details>`;
	}).join('');
}

module.exports = { renderEvent };
