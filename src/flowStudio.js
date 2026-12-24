'use strict';
// Studio와 비슷한 모양 : 아이콘이 있는 카드와 머리줄이 있는 묶음

const escapeHtml = require('./escapeHtml');

// 이벤트 종류별 그림 (16 × 16 선 그림)
const ICONS = {
	'Write Log': 'M2 4h7M12 4h2M2 8h2M7 8h7M2 12h6M11 12h3M10.5 2.5v3M5.5 6.5v3M9.5 10.5v3',
	'Code Expression': 'M2 4h12M2 8h12M2 12h8',
	'Block': 'M2.5 2.5h7v7h-7zM6.5 6.5h7v7h-7z',
	'If': 'M8 2v4M8 6L3.5 10v4M8 6l4.5 4v4',
	'Try Catch': 'M8 1.8l5 2v4c0 3-2 5-5 6.4C5 12.800 3 10.800 3 7.800v-4z',
	'Task': 'M4 1.800h5l3.500 3.500v9H4zM9 1.800v3.500h3.500',
	'Loop': 'M13 6.500A5.300 5.300 0 0 0 3.500 5M3 9.500A5.300 5.300 0 0 0 12.500 11M3.500 2v3h3M12.500 14v-3h-3',
	'': 'M3 3h10v10H3z'
};
const LOOP_TYPES = ['For', 'While', 'Do While', 'Retry'];
const TASK_TYPES = ['Task', 'Call Task', 'Sub Task'];

function renderIcon(type) {
	const key = LOOP_TYPES.includes(type) ? 'Loop' : TASK_TYPES.includes(type) ? 'Task' : type;
	return `<svg viewBox="0 0 16 16"><path d="${ICONS[key] ?? ICONS['']}"/></svg>`;
}

function renderNotes(event) {
	const notes = [event.linked ? '' : '연결 안 됨', event.disabled ? '사용 안 함' : ''].filter(Boolean);
	return notes.map((note) => `<span class="note">${note}</span>`).join('');
}

function renderEvent(event, renderEvents) {
	const state = `${event.disabled ? ' off' : ''}${event.linked ? '' : ' alone'}`;
	const tooltip = escapeHtml([event.type, event.title === event.type ? '' : event.title, event.description, event.condition && `조건 : ${event.condition}`].filter(Boolean).join('\n'));
	const caption = escapeHtml(event.caption);
	const number = `<span class="no">${escapeHtml(event.index)}</span>${renderIcon(event.type)}`;

	if (event.isGroup) {
		return `<details class="group${state}" data-id="${escapeHtml(event.id)}"${event.collapsed ? '' : ' open'}>
			<summary title="${tooltip}">${number}<b>${escapeHtml(event.type)}</b><span class="caption">${caption}</span>${renderNotes(event)}<span class="fold" title="접기 / 펼치기"></span></summary>
			<div class="lanes${event.type === 'If' ? ' side' : ''}">${renderLanes(event, renderEvents)}</div></details>`;
	}
	if (event.type === 'Task') {
		return `<div class="node task${state}" data-id="${escapeHtml(event.id)}" data-task="${escapeHtml(event.callName)}" tabindex="0" title="${tooltip}">${number}<b>${caption}</b>${renderNotes(event)}</div>`;
	}
	const isCode = event.code !== undefined;
	const action = isCode ? ` data-code="${escapeHtml(event.id)}" tabindex="0"` : event.callName ? ` data-task="${escapeHtml(event.callName)}" tabindex="0"` : '';
	return `<div class="node card${isCode ? ' code' : ''}${state}" data-id="${escapeHtml(event.id)}"${action} title="${tooltip}">
		<div class="head">${number}<b>${escapeHtml(event.type)}</b>${renderNotes(event)}</div><div class="caption">${caption}</div></div>`;
}

// If는 Then과 Else를 나란히 놓고, 비어 있는 쪽도 보여준다.
function renderLanes(event, renderEvents) {
	const names = event.type === 'If' ? ['Then', 'Else'] : [];
	const groups = names.length > 0 ? names.map((label) => event.groups.find((group) => group.label === label) ?? { label, events: [] }) : event.groups;
	if (groups.length === 0) {
		return '<div class="empty">비어 있음</div>';
	}
	return groups.map((group) => {
		const body = group.events.length > 0 ? renderEvents(group.events) : '<div class="empty">비어 있음</div>';
		if (!group.label) {
			return `<div class="lane">${body}</div>`;
		}
		return `<details class="section"${group.collapsed ? '' : ' open'}><summary>${escapeHtml(group.label)}<span class="fold" title="접기 / 펼치기"></span></summary><div class="lane">${body}</div></details>`;
	}).join('');
}

module.exports = { renderEvent };
