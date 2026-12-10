/**
 * Drop-down of a day, with one checkbox per marker and per recurring item. Unlike
 * the native menu it stays open while several boxes are toggled. It reuses the `menu` classes so themes apply.
 */

import { Component } from 'obsidian';
import { t } from '../i18n';
import type { MarkerDefinition } from '../utils/markers';
import { markerName, renderMarker } from './marker-view';

export interface PopoverRequest {
	anchor: HTMLElement;
	title: string;
	definitions: readonly MarkerDefinition[];
	selected: readonly string[];
	toggle: (value: string, enabled: boolean) => Promise<string[]>;
	recurring: readonly { label: string; active: boolean }[];
	toggleRecurring: (index: number, active: boolean) => Promise<void>;
	/** Ask the owner to unload this component. */
	close: () => void;
}

const MARGIN = 8;

export class MarkerPopover extends Component {
	private element: HTMLElement | null = null;
	private readonly boxes = new Map<string, HTMLInputElement>();

	constructor(private readonly request: PopoverRequest) {
		super();
	}

	override onload(): void {
		const { anchor, title } = this.request;
		const doc = anchor.doc;
		const element = doc.body.createDiv({
			cls: 'menu obsical-popover',
			attr: { role: 'dialog', 'aria-label': title },
		});
		this.element = element;
		element.createDiv({ cls: 'obsical-popover-title', text: title });
		this.renderItems(element);
		this.renderRecurring(element);
		this.position(element);

		const onOutside = (event: Event): void => {
			if (!element.contains(event.target as Node)) {
				this.request.close();
			}
		};
		this.registerDomEvent(doc, 'pointerdown', onOutside, true);
		this.registerDomEvent(doc, 'wheel', onOutside, true);
		this.registerDomEvent(doc, 'touchmove', onOutside, true);
		this.registerDomEvent(anchor.win, 'resize', () => {
			this.request.close();
		});
		this.registerDomEvent(
			doc,
			'keydown',
			(event) => {
				if (event.key === 'Escape') {
					event.preventDefault();
					event.stopPropagation();
					this.request.close();
					anchor.focus();
				}
			},
			true,
		);
		element.querySelector('input')?.focus();
	}

	override onunload(): void {
		this.element?.remove();
		this.element = null;
	}

	private renderItems(element: HTMLElement): void {
		const { definitions, selected } = this.request;
		// Markers no longer configured stay listed so that they can be removed.
		const configured = definitions.map((definition) => definition.value).filter(Boolean);
		const values = [...new Set([...configured, ...selected])];
		if (values.length === 0) {
			element.createDiv({ cls: 'obsical-popover-empty', text: t('noMarkers') });
		}
		for (const value of values) {
			const item = element.createEl('label', { cls: 'menu-item obsical-popover-item' });
			const box = item.createEl('input', { type: 'checkbox' });
			box.checked = selected.includes(value);
			this.boxes.set(value, box);
			renderMarker(item, value);
			item.createSpan({ cls: 'menu-item-title', text: markerName(value, definitions) });
			box.addEventListener('change', () => {
				void this.toggle(value, box);
			});
		}
	}

	private renderRecurring(element: HTMLElement): void {
		const { recurring } = this.request;
		if (recurring.length === 0) {
			return;
		}
		element.createDiv({ cls: 'obsical-popover-title', text: t('recurringTitle') });
		recurring.forEach(({ label, active }, index) => {
			const item = element.createEl('label', { cls: 'menu-item obsical-popover-item' });
			const box = item.createEl('input', { type: 'checkbox' });
			box.checked = active;
			item.createSpan({ cls: 'menu-item-title', text: label });
			box.addEventListener('change', () => {
				this.request.toggleRecurring(index, box.checked).catch(() => {
					box.checked = !box.checked;
				});
			});
		});
	}

	private async toggle(value: string, box: HTMLInputElement): Promise<void> {
		try {
			const stored = await this.request.toggle(value, box.checked);
			for (const [other, otherBox] of this.boxes) {
				otherBox.checked = stored.includes(other);
			}
		} catch {
			// The owner already reported the error; undo the visual change.
			box.checked = !box.checked;
		}
	}

	private position(element: HTMLElement): void {
		const { anchor } = this.request;
		const target = anchor.getBoundingClientRect();
		const size = element.getBoundingClientRect();
		const left = Math.min(target.left, anchor.win.innerWidth - size.width - MARGIN);
		const below = target.bottom + 2;
		const fitsBelow = below + size.height <= anchor.win.innerHeight - MARGIN;
		const top = fitsBelow ? below : target.top - size.height - 2;
		element.setCssStyles({
			left: `${Math.max(MARGIN, left)}px`,
			top: `${Math.max(MARGIN, top)}px`,
		});
	}
}
