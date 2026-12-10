/**
 * Right click (long press on Android) on a day.
 *
 * Obsidian opens the menu of the editor from a listener that captures the event
 * on the document, before it reaches the calendar. A capturing listener on the
 * window runs earlier still, and keeps the event for itself.
 */

import type { App, Component } from 'obsidian';

const ATTRIBUTE = 'data-obsical-menu';
const handlers = new WeakMap<Element, () => void>();

/** Run `open` instead of any other menu when the element is right-clicked. */
export function setContextMenu(element: HTMLElement, open: () => void): void {
	element.setAttribute(ATTRIBUTE, '');
	handlers.set(element, open);
}

function targetOf(event: Event): Element | null {
	// Text nodes and the window itself have no `closest`.
	const target = event.target as Partial<Element> | null;
	return target?.closest?.(`[${ATTRIBUTE}]`) ?? null;
}

function swallow(event: Event): void {
	event.preventDefault();
	event.stopImmediatePropagation();
}

function listen(owner: Component, win: Window): void {
	owner.registerDomEvent(
		win,
		'contextmenu',
		(event) => {
			const element = targetOf(event);
			const open = element && handlers.get(element);
			if (open) {
				swallow(event);
				open();
			}
		},
		true,
	);
	// The right button must not move the cursor of the editor either.
	owner.registerDomEvent(
		win,
		'mousedown',
		(event) => {
			if (event.button === 2 && targetOf(event)) {
				swallow(event);
			}
		},
		true,
	);
}

/** Listen on the main window and on every pop-out window, present or future. */
export function registerContextMenus(owner: Component, app: App): void {
	const known = new Set<Window>();
	const add = (win: Window): void => {
		if (!known.has(win)) {
			known.add(win);
			listen(owner, win);
		}
	};
	add(window);
	owner.registerEvent(
		app.workspace.on('window-open', (_, win) => {
			add(win);
		}),
	);
	app.workspace.onLayoutReady(() => {
		app.workspace.iterateAllLeaves((leaf) => {
			add(leaf.view.containerEl.win);
		});
	});
}
