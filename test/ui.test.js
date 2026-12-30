'use strict';
// 실제 VS Code를 따로 띄워 흐름도의 누르기, 속성, 이동을 시험하고 화면을 저장한다. test/run.ps1 -UI 로 실행한다.
// ui.test.js 저장할폴더 [프로젝트 폴더]  (프로젝트 폴더가 빈 값이면 가상 프로젝트)

const { spawn } = require('child_process');
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { createSampleProject } = require('./sample');

const LIMIT = 45000;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function until(find, what) {
	const start = Date.now();
	while (Date.now() - start < LIMIT) {
		const value = await find();
		if (value) {
			return value;
		}
		await sleep(250);
	}
	throw new Error(`시간 초과 : ${what}`);
}

// 화면 하나에 연결해 명령을 보낸다. (Chrome DevTools Protocol)
async function attach(target) {
	const socket = new WebSocket(target.webSocketDebuggerUrl);
	await Promise.race([new Promise((resolve) => { socket.onopen = resolve; }), sleep(3000)]);
	if (socket.readyState !== WebSocket.OPEN) {
		throw new Error('화면에 연결하지 못함');
	}
	const waiting = new Map();
	socket.onmessage = ({ data }) => {
		const message = JSON.parse(data);
		waiting.get(message.id)?.(message.result);
	};
	const send = (method, params = {}) => new Promise((resolve) => {
		const id = waiting.size + 1;
		waiting.set(id, resolve);
		socket.send(JSON.stringify({ id, method, params }));
	});
	const run = async (expression) => {
		const result = await send('Runtime.evaluate', { returnByValue: true, expression });
		if (result?.exceptionDetails) {
			throw new Error(result.exceptionDetails.exception?.description);
		}
		return result?.result?.value;
	};
	return { send, run };
}

// 파일이 바뀌면 새로 고침을 누르지 않아도 목록, 흐름도, 속성, 코드가 바뀌는지 본다. 파일을 고치므로 가상 프로젝트로만 한다.
async function testAutoRefresh(folder, { flow, main, click, doubleClick, pointOf, properties, readScreen }) {
	const awx = path.join(folder, '시험 프로젝트.awx');
	const edit = (before, after) => {
		const text = fs.readFileSync(awx, 'utf8');
		assert.ok(text.includes(before), before);
		fs.writeFileSync(awx, text.replace(before, after));
	};
	// 다시 그리는 동안에는 화면이 잠깐 비어 있다.
	const has = (expression, word) => async () => {
		try {
			return (await expression()).includes(word);
		} catch {
			return false;
		}
	};

	await click(await pointOf('[data-id="log-1"]'));
	edit('Message="&quot;시험 시작&quot;"', 'Message="&quot;바뀐 문구&quot;"');
	await until(has(properties, '바뀐 문구'), '바뀐 속성');

	await click(await pointOf('.group > summary > .fold'));
	assert.strictEqual(await flow(`document.querySelector('.group').open`), false, '묶음이 접혀야 함');
	edit('변수 초기화', '값 준비');
	await until(has(() => flow(`document.querySelector('.code').innerText`), '값 준비'), '바뀐 흐름도');
	await sleep(500);
	assert.strictEqual(await flow(`document.querySelector('.group').open`), false, '다시 그려도 접은 묶음은 접혀 있어야 함');
	assert.match(await properties(), /바뀐 문구/, '다시 그려도 속성 창은 열려 있어야 함');

	edit('int_Count = 0;', 'int_Count = 7;');
	await until(has(() => main.run(`[...document.querySelectorAll('.editor-instance .view-lines')].map((item) => item.innerText).join().replace(/\\s/g, ' ')`), 'int_Count = 7;'), '바뀐 코드');

	fs.cpSync(path.join(folder, 'Task_Sample_Read'), path.join(folder, 'Task_Sample_New'), { recursive: true });
	fs.renameSync(path.join(folder, 'Task_Sample_New', 'Task_Sample_Read.awx'), path.join(folder, 'Task_Sample_New', 'Task_Sample_New.awx'));
	const info = JSON.parse(fs.readFileSync(path.join(folder, 'process.json'), 'utf8'));
	info.fileList.push('Task_Sample_New\\Task_Sample_New.awx');
	fs.writeFileSync(path.join(folder, 'process.json'), JSON.stringify(info));
	await until(has(() => main.run(`document.querySelector('.sidebar .monaco-list').innerText`), 'Task_Sample_New'), '목록에 추가된 태스크');

	// 앞에서 접은 묶음 안에 태스크가 있으므로 먼저 펼친다.
	await click(await pointOf('.group > summary > .fold'));
	fs.writeFileSync(path.join(folder, 'process.json'), '');
	await doubleClick(await pointOf('[data-task]'));
	await until(has(() => readScreen('.notification-toast'), 'process.json을 읽을 수 없습니다'), '태스크를 열 수 없다는 알림');
	fs.writeFileSync(path.join(folder, 'process.json'), JSON.stringify(info));
	await until(has(() => main.run(`document.querySelector('.sidebar .monaco-list').innerText`), 'Task_Sample_New'), '되돌아온 목록');
}

async function testStyle(style, port, root, realFolder) {
	const folder = realFolder ?? createSampleProject(path.join(root, `sample-${style}`));
	const userData = path.join(root, `user-${style}`);
	fs.mkdirSync(path.join(userData, 'User'), { recursive: true });
	fs.writeFileSync(path.join(userData, 'User', 'settings.json'), JSON.stringify({
		'aworksViewer.flowStyle': style, 'workbench.startupEditor': 'none', 'workbench.secondarySideBar.defaultVisibility': 'hidden',
		'telemetry.telemetryLevel': 'off', 'update.mode': 'none', 'security.workspace.trust.enabled': false
	}));
	// 새 프로젝트가 실제 문서 폴더에 만들어지지 않도록 사용자 폴더를 시험용 폴더로 바꾼다.
	const home = path.join(root, `home-${style}`);
	const studioFolder = path.join(home, 'Documents', 'aworks', 'RPAXmlData');
	fs.mkdirSync(studioFolder, { recursive: true });
	const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^(ELECTRON_RUN_AS_NODE|USERPROFILE|OneDrive.*)$/i.test(name)));
	env.USERPROFILE = home;
	const child = spawn(process.execPath, [
		`--user-data-dir=${userData}`, `--extensions-dir=${path.join(root, 'extensions')}`, `--extensionDevelopmentPath=${path.join(__dirname, '..')}`,
		`--remote-debugging-port=${port}`, '--skip-welcome', '--skip-release-notes', '--disable-telemetry', folder
	], { env, stdio: 'ignore' });
	const getJson = async (name) => {
		try {
			return await (await fetch(`http://127.0.0.1:${port}/${name}`, { signal: AbortSignal.timeout(3000) })).json();
		} catch {
			return undefined;
		}
	};

	let shot;
	try {
		const main = await attach(await until(async () => (await getJson('json'))?.find((item) => item.type === 'page' && item.url.includes('workbench')), 'VS Code 창'));
		await main.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 860, deviceScaleFactor: 1, mobile: false });
		const mouse = (type, [x, y], more = {}) => main.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1, ...more });
		const press = async (point, clickCount = 1) => {
			await mouse('mousePressed', point, { clickCount });
			await mouse('mouseReleased', point, { clickCount });
		};
		const click = async (point) => { await press(point); await sleep(900); };
		const doubleClick = async (point) => { await press(point); await sleep(100); await press(point, 2); await sleep(1200); };
		const tabs = () => main.run(`[...document.querySelectorAll('.tab')].map((tab) => tab.innerText.trim())`);
		shot = async (name) => {
			const { data } = await main.send('Page.captureScreenshot', { format: 'png' });
			fs.writeFileSync(path.join(root, `${style}-${name}.png`), Buffer.from(data, 'base64'));
		};

		// 폴더를 열면 목록이 저절로 나와야 한다. 첫 줄은 프로젝트, 둘째 줄은 시작 프로세스
		await click(await until(() => main.run(`(() => {
			const row = document.querySelector('.sidebar .composite.title')?.innerText.includes('A.Works') && document.querySelectorAll('.sidebar .monaco-list-row')[1];
			const box = row && row.getBoundingClientRect();
			return box && [box.x + 110, box.y + box.height / 2];
		})()`), '프로젝트 목록'));

		const flow = await until(async () => {
			for (const target of (await getJson('json') ?? []).filter((item) => item.type === 'iframe' && item.url.startsWith('vscode-webview'))) {
				try {
					const frame = await attach(target);
					const run = (expression) => frame.run(`((document) => (${expression}))(document.getElementById('active-frame').contentDocument)`);
					if (await run(`!!document.getElementById('flow')`)) {
						return run;
					}
				} catch {
					// 아직 그려지지 않은 화면이면 다시 찾는다.
				}
			}
			return undefined;
		}, '흐름도');
		await sleep(800);

		const pointOf = async (selector) => {
			const frame = await main.run(`(() => { const box = document.querySelector('iframe.webview').getBoundingClientRect(); return [box.x, box.y]; })()`);
			// 속성 창이 열리면 흐름도가 좁아져 화면 밖으로 나간 것이 있으므로, 먼저 보이는 곳으로 옮긴다.
			const box = await flow(`(() => {
				const item = document.querySelector(${JSON.stringify(selector)});
				const page = document.getElementById('page');
				const isVisible = (box) => box.left >= 0 && box.right <= page.clientWidth && box.top >= 50 && box.top + 24 <= page.clientHeight;
				if (!isVisible(item.getBoundingClientRect())) {
					item.scrollIntoView({ block: 'center', inline: 'center' });
				}
				const box = item.getBoundingClientRect();
				return [box.x + Math.min(80, box.width / 2), box.y + 12];
			})()`);
			return [frame[0] + box[0], frame[1] + box[1]];
		};
		const properties = () => flow(`document.getElementById('props').hidden ? '' : document.getElementById('props').innerText`);
		const openCount = () => flow(`document.querySelectorAll('details[open]').length`);
		assert.strictEqual(await flow('document.body.dataset.style'), style);

		const before = await tabs();
		await click(await pointOf('.node'));
		// VS Code를 막 켠 뒤에는 1초 넘게 걸릴 때가 있어, 정해진 시간만 기다리지 않고 나올 때까지 본다.
		assert.match(await until(properties, '한 번 클릭하면 나오는 속성'), /속성/);
		assert.deepStrictEqual(await tabs(), before, '한 번 클릭으로 탭이 열리면 안 됨');
		await shot('속성');

		const opened = await openCount();
		await click(await pointOf('.group > summary > .fold'));
		assert.notStrictEqual(await openCount(), opened, '화살표로 접혀야 함');
		await click(await pointOf('.group > summary > .fold'));

		const [x, y] = await pointOf('.node');
		const start = await flow(`document.querySelector('.start').getBoundingClientRect().x`);
		await mouse('mousePressed', [x, y], { button: 'right', buttons: 2 });
		for (const step of [10, 30, 60]) {
			await mouse('mouseMoved', [x + step, y + step / 2], { button: 'right', buttons: 2 });
		}
		await mouse('mouseReleased', [x + 60, y + 30], { button: 'right' });
		await sleep(400);
		assert.strictEqual(Math.round(await flow(`document.querySelector('.start').getBoundingClientRect().x`) - start), 60, '우클릭으로 끈 만큼 움직여야 함');
		assert.deepStrictEqual(await tabs(), before, '끌었을 때 탭이 열리면 안 됨');

		await doubleClick(await pointOf('.code'));
		assert.strictEqual((await tabs()).length, before.length + 1, '코드를 더블클릭하면 탭이 하나 열려야 함');
		await shot('코드');

		const readScreen = (selector) => main.run(`[...document.querySelectorAll(${JSON.stringify(selector)})].map((item) => item.innerText.replace(/\\s+/g, ' ')).join(' | ')`);
		if (!realFolder) {
			await testAutoRefresh(folder, { flow, main, click, doubleClick, pointOf, properties, readScreen });
			await shot('자동 반영');
		}

		const pressEnter = async () => {
			for (const type of ['rawKeyDown', 'keyUp']) {
				await main.send('Input.dispatchKeyEvent', { type, key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
			}
		};
		const addProject = async (name) => {
			await click(await main.run(`(() => { const box = document.querySelector('.sidebar [aria-label^="새 프로젝트(프로세스) 생성"]').getBoundingClientRect(); return [box.x + box.width / 2, box.y + box.height / 2]; })()`));
			await main.send('Input.insertText', { text: name });
			await sleep(300);
			await pressEnter();
			const place = await until(() => readScreen('.quick-input-list .monaco-list-row.focused'), '만들 곳 목록');
			assert.ok(place.includes(studioFolder), `시험용 폴더가 먼저 나와야 함 : ${place}`);
			await shot('만들 곳');
			await pressEnter();
		};
		await addProject('새 시험');
		await until(() => fs.existsSync(path.join(studioFolder, '새 시험', 'process.json')), '새 프로젝트 파일');
		await until(async () => (await tabs()).includes('새 시험'), '새 프로젝트의 흐름도');
		const notice = await until(async () => {
			const text = await readScreen('.notification-toast');
			return text.includes('프로젝트를 만들었습니다') && text;
		}, '새 프로젝트 알림');
		assert.ok(notice.includes('새 창에서 열기'), notice);
		await sleep(800);
		await shot('새 프로젝트');
		await addProject('새 시험');
		await until(async () => (await readScreen('.notification-toast')).includes('이미 있습니다'), '같은 이름 알림');
		assert.deepStrictEqual(fs.readdirSync(studioFolder), ['새 시험']);
		console.log(`통과 : ${style}`);
		return true;
	} catch (error) {
		console.log(`실패 : ${style}\n${error.stack}`);
		await shot?.('실패');
		return false;
	} finally {
		const version = await getJson('json/version');
		if (version) {
			const socket = new WebSocket(version.webSocketDebuggerUrl);
			socket.onopen = () => socket.send(JSON.stringify({ id: 1, method: 'Browser.close' }));
		}
		// 스스로 닫히기를 기다리고, 10초가 지나도 남아 있으면 끝낸다.
		for (let count = 0; count < 40 && child.exitCode === null; count++) {
			await sleep(250);
		}
		if (child.exitCode === null) {
			child.kill();
		}
	}
}

(async () => {
	const root = path.resolve(process.argv[2]);
	const folder = process.argv[3] ? path.resolve(process.argv[3]) : undefined;
	// 방금 쓴 포트를 다시 쓰면 연결되지 않을 때가 있어 매번 다른 번호를 쓴다.
	const port = 20000 + Math.floor(Math.random() * 20000);
	const results = await Promise.all([testStyle('simple', port, root, folder), testStyle('studio', port + 1, root, folder)]);
	console.log(`저장한 화면 : ${root}`);
	process.exit(results.every(Boolean) ? 0 : 1);
})();
