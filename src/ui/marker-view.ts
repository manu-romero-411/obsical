/** Rendering of a single marker, either an emoji or a registered icon. */

import { setIcon } from 'obsidian';
import { ICON_PREFIX, type MarkerDefinition } from '../utils/markers';

export function markerName(value: string, definitions: readonly MarkerDefinition[]): string {
	const label = definitions.find((definition) => definition.value === value)?.label.trim();
	if (label) {
		return label;
	}
	return value.startsWith(ICON_PREFIX) ? value.slice(ICON_PREFIX.length) : value;
}

export function renderMarker(parent: HTMLElement, value: string): HTMLElement {
	const element = parent.createSpan({ cls: 'obsical-marker' });
	if (!value.startsWith(ICON_PREFIX)) {
		element.setText(value);
		return element;
	}
	setIcon(element, value.slice(ICON_PREFIX.length));
	if (!element.firstElementChild) {
		// The icon pack that provided it is missing or not loaded yet.
		element.setText('▫');
	}
	return element;
}
