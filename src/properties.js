'use strict';
// 이벤트의 속성을 속성 창에 보여줄 모양으로 정리한다.

// 화면 위치, 내부 번호처럼 볼 필요가 없는 값. ScreenShot은 이미지가 아니라 파일 이름만 들어 있다.
const HIDDEN = new Set([
	'ID', 'Index', 'X', 'Y', 'HasBreakPoint', 'Compatibility', 'ErrorPropertyName', 'ErrorPropertyContent',
	'IsCollapsed', 'Editing', 'ScreenShot', 'RelativeFilePath'
]);
const COMMON = ['TitleName', 'Description', 'BeforeWaitTime', 'AfterWaitTime', 'IsContinueRun', 'IsDisable', 'Timeout'];

// 파일에 적힌 이름과 Studio 화면에 보이는 이름이 다른 속성
const LABELS = {
	Timeout: 'Time Out', TypeOption: 'Option', LibraryTaskName: 'SubTask Name', WindowVariable: 'Window', ComboBoxItem: 'ComboBox Item',
	DataTable: 'DataTable', InputDataTable: 'Input DataTable', OutputDataTable: 'Output DataTable', ColumnConfig: 'Column Configuration',
	JavaScript: 'Script', JavaScriptVariable: 'Script Variable', HBrowserType: 'Browser Type', InputDialogType: 'Input Type'
};

// BeforeWaitTime → Before Wait Time, IsDisable → Disable
function toLabel(name) {
	return LABELS[name] ?? name.replace(/^Is(?=[A-Z])/, '').replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2');
}

// 따옴표로 직접 적은 비밀번호는 가린다. 변수 이름은 그대로 보여준다.
function hideSecret(name, value, isPassword) {
	return (isPassword || /passw(or)?d|pwd|pw\d*$|secret|비밀번호|암호/i.test(name)) && /^\s*[$@]*"[^"]/.test(value) ? '●●●●●●' : value;
}

function toValue(name, value) {
	if (name === 'JavaScript') {
		return Buffer.from(value, 'base64').toString('utf8');
	}
	return value.startsWith('<?xml') ? value.replace(/></g, '>\n<') : value;
}

function describeEvent(event) {
	const isPassword = (event.attrs.IsPassword ?? '').toLowerCase() === 'true';
	const all = Object.entries(event.attrs).filter(([name]) => !HIDDEN.has(name)).concat(event.fields.map(({ name, value }) => [name, value]));
	const toRow = ([name, value]) => ({
		name: toLabel(name),
		value: hideSecret(name, toValue(name, value), isPassword && ['Input', 'TextData', 'Text'].includes(name))
	});
	// 원본 셀렉터는 길고 볼 일이 적어 맨 아래에 둔다.
	const isOrigin = ([name]) => name === 'OriginSelector';
	const filled = all.filter(([, value]) => value.trim()).sort((a, b) => isOrigin(a) - isOrigin(b));
	const toRows = (isCommon) => filled.filter(([name]) => COMMON.includes(name) === isCommon).map(toRow);
	const toParameters = (direction) => event.parameters.filter((item) => item.direction === direction)
		.map(({ name, type, value }) => ({ name, type, value: hideSecret(name, value, false) || '(비어 있음)' }));

	return {
		index: event.index,
		type: event.type,
		title: event.title === event.type ? '' : event.title,
		error: event.attrs.ErrorPropertyContent ?? '',
		sections: [
			{ label: '속성', rows: toRows(false) },
			{ label: 'Input', rows: toParameters('Input') },
			{ label: 'Output', rows: toParameters('Output') },
			{ label: '공통', rows: toRows(true) }
		].filter((section) => section.rows.length > 0),
		empty: all.filter(([, value]) => !value.trim()).map(([name]) => toLabel(name))
	};
}

module.exports = { describeEvent };
