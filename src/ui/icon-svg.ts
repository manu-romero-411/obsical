/** Conversion of the SVG files of icon packs into Obsidian icons. */

import { addIcon, type Plugin, removeIcon } from 'obsidian';
import { styleRules } from '../utils/icon-packs';

const UNSAFE_ELEMENTS = 'script, style, foreignObject, iframe';
/** Root attributes replaced so that the icon fills the box of Obsidian icons. */
const REPLACED = new Set(['x', 'y', 'width', 'height', 'class', 'id', 'version', 'viewbox']);

function viewBoxOf(root: Element): string {
	const width = parseFloat(root.getAttribute('width') ?? '') || 24;
	const height = parseFloat(root.getAttribute('height') ?? '') || width;
	return root.getAttribute('viewBox') ?? `0 0 ${width} ${height}`;
}

/**
 * Colored icons often use style sheets, which would apply to the whole app: move
 * their rules onto the elements.
 */
function inlineStyles(root: Element): void {
	const styles = new Map<Element, string[]>();
	for (const sheet of Array.from(root.querySelectorAll('style'))) {
		for (const { selector, declarations } of styleRules(sheet.textContent ?? '')) {
			try {
				root.querySelectorAll(selector).forEach((element) => {
					styles.set(element, [...(styles.get(element) ?? []), declarations]);
				});
			} catch {
				// A selector that the browser does not understand.
			}
		}
	}
	for (const [element, declarations] of styles) {
		const own = element.getAttribute('style') ?? '';
		element.setAttribute('style', [...declarations, own].filter(Boolean).join(';'));
	}
}

function sanitize(root: Element): void {
	inlineStyles(root);
	root.querySelectorAll(UNSAFE_ELEMENTS).forEach((element) => {
		element.remove();
	});
	for (const element of [root, ...Array.from(root.querySelectorAll('*'))]) {
		for (const { name, value } of Array.from(element.attributes)) {
			const external = name.endsWith('href') && !value.startsWith('#');
			if (name.toLowerCase().startsWith('on') || external) {
				element.removeAttribute(name);
			}
		}
	}
}

/**
 * Content for `addIcon`, which expects a 100×100 box: the original SVG nested and
 * scaled, keeping how it is painted. Null when the source is not an SVG.
 */
export function iconContent(source: string): string | null {
	const parsed = new DOMParser().parseFromString(source, 'image/svg+xml');
	const root = parsed.documentElement;
	if (root.localName !== 'svg') {
		return null;
	}
	sanitize(root);
	const viewBox = viewBoxOf(root);
	for (const { name } of Array.from(root.attributes)) {
		if (REPLACED.has(name.toLowerCase())) {
			root.removeAttribute(name);
		}
	}
	const attributes = { viewBox, x: '0', y: '0', width: '100', height: '100' };
	for (const [name, value] of Object.entries(attributes)) {
		root.setAttribute(name, value);
	}
	// Single color icons follow the text color.
	if (!root.hasAttribute('fill')) {
		root.setAttribute('fill', 'currentColor');
	}
	return new XMLSerializer().serializeToString(root);
}

/** Register an icon until the plugin is unloaded. */
export function registerIcon(plugin: Plugin, id: string, content: string): void {
	addIcon(id, content);
	plugin.register(() => {
		removeIcon(id);
	});
}
