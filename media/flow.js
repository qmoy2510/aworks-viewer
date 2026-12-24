// 흐름도 화면 안에서 돌아가는 코드 : 속성 보기, 더블클릭으로 열기, 확대 / 축소, 끌어서 이동, 접기 / 펼치기
(() => {
	const vscode = acquireVsCodeApi();
	const flow = document.getElementById('flow');
	if (!flow) {
		return;
	}
	const page = document.getElementById('page');
	const props = document.getElementById('props');
	const zoomLabel = document.getElementById('zoomReset');
	const saved = vscode.getState() ?? {};
	const { style } = document.body.dataset;
	let zoom = 1;
	let center = 0;
	let selectedID = '';
	let shownView = '';
	const folds = saved.style === style ? saved.folds ?? {} : {};

	// center는 흐름도 왼쪽 끝에서 화면 가운데까지의 거리
	const save = () => {
		center = page.clientWidth / 2 - flow.getBoundingClientRect().left;
		vscode.setState({ zoom, style, left: page.scrollLeft, top: page.scrollTop, folds, selectedID: props.hidden ? '' : selectedID });
	};

	// ---- 확대 / 축소, 접기 / 펼치기

	// 화면의 (x, y)에 있던 곳이 그대로 있도록 크기를 바꾼다.
	const setZoom = (value, x = page.clientWidth / 2, y = page.clientHeight / 2) => {
		const next = Math.min(2, Math.max(0.2, Math.round(value * 10) / 10));
		const ratio = next / zoom;
		const before = flow.getBoundingClientRect();
		zoom = next;
		flow.style.zoom = zoom;
		const after = flow.getBoundingClientRect();
		zoomLabel.textContent = `${Math.round(zoom * 100)}%`;
		page.scrollBy(after.left + (x - before.left) * ratio - x, after.top + (y - before.top) * ratio - y);
		save();
	};
	const centerStart = () => {
		const start = flow.querySelector('.start').getBoundingClientRect();
		page.scrollTo(page.scrollLeft + start.left + (start.width - page.clientWidth) / 2, 0);
	};

	document.getElementById('zoomIn').addEventListener('click', () => setZoom(zoom + 0.1));
	document.getElementById('zoomOut').addEventListener('click', () => setZoom(zoom - 0.1));
	zoomLabel.addEventListener('click', () => setZoom(1));
	page.addEventListener('wheel', (event) => {
		if (event.ctrlKey) {
			event.preventDefault();
			setZoom(zoom + (event.deltaY < 0 ? 0.1 : -0.1), event.clientX, event.clientY);
		}
	}, { passive: false });

	const toggleAll = (open) => {
		flow.querySelectorAll('details').forEach((item) => { item.open = open; });
		centerStart();
	};
	document.getElementById('expand').addEventListener('click', () => toggleAll(true));
	document.getElementById('collapse').addEventListener('click', () => toggleAll(false));

	// 다시 그려도 접고 펼친 상태가 남게 한다. 묶음은 이벤트 ID로, 안쪽 갈래(Then, Catch 등)는 묶음 ID와 순서로 구분한다.
	const keyOf = (item) => item.dataset.id ?? `${item.closest('.group').dataset.id}/${[...item.parentElement.children].indexOf(item)}`;
	flow.querySelectorAll('details').forEach((item) => { item.open = folds[keyOf(item)] ?? item.open; });
	flow.addEventListener('toggle', ({ target }) => {
		folds[keyOf(target)] = target.open;
		save();
	}, true);

	// ---- 속성 창

	const make = (tag, className, text = '') => {
		const element = document.createElement(tag);
		element.className = className;
		element.textContent = text;
		return element;
	};
	const showSelected = () => {
		const box = flow.querySelector('.selected');
		(box?.matches('.group') ? box.firstElementChild : box)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
	};
	const closeProperties = () => {
		flow.querySelector('.selected')?.classList.remove('selected');
		selectedID = '';
		props.hidden = true;
		save();
	};
	const showProperties = ({ index, type, title, error, sections, empty }) => {
		const close = make('button', 'close', '×');
		close.title = '닫기 (Esc)';
		close.addEventListener('click', closeProperties);
		const head = make('div', 'props-head');
		head.append(make('span', 'props-type', `${index} ${type}`), close, make('div', 'props-title', title));

		const parts = sections.flatMap(({ label, rows }) => {
			const list = make('dl', '');
			for (const { name, type: valueType, value } of rows) {
				const isLong = valueType !== undefined || value.length > 40 || value.includes('\n');
				const term = make('dt', isLong ? 'long' : '', name);
				if (valueType) {
					term.append(make('span', 'props-kind', ` ${valueType}`));
				}
				list.append(term, make('dd', isLong ? 'long' : '', value));
			}
			return [make('h3', '', label), list];
		});
		if (error) {
			parts.unshift(make('div', 'props-error', `Studio에 저장된 오류 : ${error}`));
		}
		if (empty.length > 0) {
			parts.push(make('div', 'props-empty', `비어 있는 속성 : ${empty.join(', ')}`));
		}
		props.replaceChildren(head, ...parts);
		props.scrollTop = 0;
		props.hidden = false;
		showSelected();
		save();
	};

	let timer;
	const select = (box, wait) => {
		flow.querySelector('.selected')?.classList.remove('selected');
		box.classList.add('selected');
		selectedID = box.dataset.id;
		clearTimeout(timer);
		timer = setTimeout(() => vscode.postMessage({ type: 'select', id: selectedID }), wait);
	};
	addEventListener('message', ({ data }) => {
		if (data.type === 'changed' && !props.hidden) {
			vscode.postMessage({ type: 'select', id: selectedID });
		}
		if (data.type !== 'properties' || data.id !== selectedID) {
			return;
		}
		if (!data.view) {
			closeProperties();
			return;
		}
		// 내용이 그대로면 읽던 위치가 처음으로 돌아가지 않게 그대로 둔다.
		const view = JSON.stringify(data.view);
		if (props.hidden || view !== shownView) {
			shownView = view;
			showProperties(data.view);
		}
	});

	// ---- 한 번 누르면 속성을 보여주고, 더블클릭하면 코드나 태스크를 연다.

	const openNode = (target) => {
		const node = target.closest('[data-code], [data-task]');
		if (node) {
			vscode.postMessage(node.dataset.code ? { type: 'code', id: node.dataset.code } : { type: 'task', name: node.dataset.task });
		}
	};
	const titleOf = (target) => target.closest('.fold') ? null : target.closest('.group > summary');

	flow.addEventListener('click', (event) => {
		const title = titleOf(event.target);
		// 묶음은 화살표를 눌렀을 때만 접는다. 키보드로 누른 것(detail이 0)은 접기로 본다.
		if (title && event.detail === 0) {
			return;
		}
		if (title) {
			event.preventDefault();
		}
		const box = title ? title.parentElement : event.target.closest('.node');
		if (box && event.detail < 2) {
			// 속성 창이 열리며 화면이 바뀌면 더블클릭이 빗나가므로, 닫혀 있을 때는 잠깐 기다렸다가 연다.
			select(box, props.hidden ? 300 : 0);
		}
	});
	flow.addEventListener('dblclick', (event) => {
		if (props.hidden) {
			clearTimeout(timer);
		}
		const title = titleOf(event.target);
		if (title) {
			title.parentElement.open = !title.parentElement.open;
		} else {
			openNode(event.target);
		}
	});
	// 더블클릭할 때 글자가 선택되지 않게 한다.
	flow.addEventListener('mousedown', (event) => {
		if (event.detail > 1 && event.target.closest('.node, summary')) {
			event.preventDefault();
		}
	});
	flow.addEventListener('keydown', (event) => {
		if (event.key === 'Enter') {
			openNode(event.target);
		}
	});
	addEventListener('keydown', (event) => {
		if (event.key === 'Escape' && !props.hidden) {
			closeProperties();
		}
	});

	// ---- 오른쪽 버튼은 어디서나, 왼쪽 버튼은 빈 곳에서 누른 채 끌면 화면이 움직인다.

	let moved = false;
	page.addEventListener('pointerdown', (event) => {
		const onScrollbar = event.clientX >= page.clientWidth || event.clientY >= page.clientHeight;
		const canDrag = event.button === 2 || (event.button === 0 && !event.target.closest('.node, summary'));
		moved = false;
		if (onScrollbar || !canDrag) {
			return;
		}
		const start = { x: event.clientX, y: event.clientY, left: page.scrollLeft, top: page.scrollTop };
		const held = event.button === 2 ? 2 : 1;
		const move = (now) => {
			// 버튼을 놓은 신호를 받지 못했어도 더 움직이지 않게 한다.
			if ((now.buttons & held) === 0) {
				page.releasePointerCapture(event.pointerId);
				return;
			}
			const x = now.clientX - start.x;
			const y = now.clientY - start.y;
			// 손이 살짝 떨린 것은 끌기로 보지 않는다.
			if (!moved && Math.hypot(x, y) < 4) {
				return;
			}
			moved = true;
			document.body.classList.add('dragging');
			page.scrollTo(start.left - x, start.top - y);
		};
		// 화면 밖에서 버튼을 놓아도 끝나도록 마우스를 잡아 둔다.
		page.setPointerCapture(event.pointerId);
		page.addEventListener('pointermove', move);
		page.addEventListener('lostpointercapture', () => {
			document.body.classList.remove('dragging');
			page.removeEventListener('pointermove', move);
		}, { once: true });
	});
	// 끌고 나서 버튼을 놓을 때는 우클릭 메뉴가 뜨지 않게 한다. 끌지 않은 우클릭은 그대로 둔다.
	document.addEventListener('contextmenu', (event) => {
		if (moved) {
			event.preventDefault();
			event.stopImmediatePropagation();
			moved = false;
		}
	}, true);

	// ---- 보던 위치 기억하기

	page.addEventListener('scroll', save);
	// 코드를 옆에 열어 화면 폭이 바뀌어도 가운데와 선택한 상자가 계속 보이게 한다.
	addEventListener('resize', () => {
		page.scrollBy(flow.getBoundingClientRect().left + center - page.clientWidth / 2, 0);
		showSelected();
	});

	// 새로 고침한 뒤에는 보던 위치로, 처음 열거나 모양을 바꾼 뒤에는 Start가 가운데 오게 한다.
	if (saved.zoom) {
		setZoom(saved.zoom);
	}
	if (saved.style === style) {
		page.scrollTo(saved.left, saved.top);
	} else {
		centerStart();
	}
	const selected = saved.selectedID && flow.querySelector(`[data-id="${CSS.escape(saved.selectedID)}"]`);
	if (selected) {
		select(selected, 0);
	}
})();
