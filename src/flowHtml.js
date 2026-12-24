'use strict';
// 태스크의 이벤트 목록을 흐름도 화면(HTML)으로 바꾼다. 상자 모양은 설정에 따라 flowSimple.js나 flowStudio.js가 그린다.

const STYLES = { simple: require('./flowSimple'), studio: require('./flowStudio') };

// 모르는 값이면 간단한 모양을 쓴다.
function toStyle(name) {
	return Object.hasOwn(STYLES, name) ? name : 'simple';
}

function renderFlow(awx, style) {
	const { renderEvent } = STYLES[toStyle(style)];
	// 앞 이벤트와 연결선으로 이어진 경우에만 화살표를 그린다.
	const renderLine = (event) => `<div class="${event.follows ? 'arrow' : 'gap'}"></div>`;
	const renderEvents = (events) => events.map((event, index) => (index === 0 ? '' : renderLine(event)) + renderEvent(event, renderEvents)).join('');
	const line = awx.events.length > 0 ? renderLine(awx.events[0]) : '';
	return `<div class="flow" id="flow"><div class="start">Start</div>${line}${renderEvents(awx.events)}</div>`;
}

// source는 화면에서 파일을 불러올 때 쓰는 주소, toUri는 media 폴더의 파일 이름을 그 주소로 바꾸는 함수
function renderPage(body, { source, style, toUri }) {
	return `<!DOCTYPE html>
<html lang="ko">
<head>
	<meta charset="UTF-8">
	<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${source}; script-src ${source};">
	<link rel="stylesheet" href="${toUri('flow.css')}">
	<link rel="stylesheet" href="${toUri(`flow-${toStyle(style)}.css`)}">
</head>
<body data-style="${toStyle(style)}">
	<div class="stage">
		<div class="toolbar">
			<button id="expand">모두 펼치기</button><button id="collapse">모두 접기</button>
			<button id="zoomOut" title="축소 (Ctrl + 휠)">−</button><button id="zoomReset" title="원래 크기">100%</button><button id="zoomIn" title="확대 (Ctrl + 휠)">+</button>
		</div>
		<div class="page" id="page"><div class="canvas">${body}</div></div>
	</div>
	<aside class="props" id="props" hidden></aside>
	<script src="${toUri('flow.js')}"></script>
</body>
</html>`;
}

module.exports = { renderFlow, renderPage };
