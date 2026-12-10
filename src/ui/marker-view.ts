/** Rendering of a single marker, either an emoji or a registered icon. */

import { setIcon } from 'obsidian';
import { ICON_PREFIX, type MarkerDefinition, shortcodeName } from '../utils/markers';

export function markerName(value: string, definitions: readonly MarkerDefinition[]): string {
	const label = definitions.find((definition) => definition.value === value)?.label.trim();
	if (label) {
		return label;
	}
	return value.startsWith(ICON_PREFIX) ? value.slice(ICON_PREFIX.length) : value;
}

/** Makes the icon of a shortcode available; resolves to false when unknown. */
type ShortcodeLoader = (name: string) => Promise<boolean>;

let loadShortcode: ShortcodeLoader | null = null;

export function setShortcodeLoader(loader: ShortcodeLoader | null): void {
	loadShortcode = loader;
}

export function renderMarker(parent: HTMLElement, value: string): HTMLElement {
	const element = parent.createSpan({ cls: 'obsical-marker' });
	const shortcode = shortcodeName(value);
	const icon = value.startsWith(ICON_PREFIX) ? value.slice(ICON_PREFIX.length) : shortcode;
	if (icon === null) {
		element.setText(value);
		return element;
	}
	setIcon(element, icon);
	if (element.firstElementChild) {
		return element;
	}
	// The icon pack that provides it is missing or not read yet.
	element.setText(shortcode === null ? '▫' : value);
	if (shortcode !== null) {
		void loadShortcode?.(shortcode).then((found) => {
			if (found) {
				element.empty();
				setIcon(element, shortcode);
			}
		});
	}
	return element;
}
