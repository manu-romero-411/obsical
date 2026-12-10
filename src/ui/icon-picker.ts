/** Search over the icons of the vault packs and those registered in Obsidian. */

import { type App, type FuzzyMatch, FuzzySuggestModal, getIconIds, setIcon } from 'obsidian';
import type { PackIcon } from '../data/icon-packs';
import { t } from '../i18n';
import { iconContent } from './icon-svg';

export interface IconChoice {
	id: string;
	label: string;
	/** Null for the icons that Obsidian already knows. */
	pack: PackIcon | null;
}

async function preview(parent: HTMLElement, icon: PackIcon): Promise<void> {
	const content = iconContent(await icon.read());
	if (!content) {
		return;
	}
	const parsed = new DOMParser().parseFromString(content, 'image/svg+xml');
	parent.appendChild(parent.doc.importNode(parsed.documentElement, true));
}

export class IconPickerModal extends FuzzySuggestModal<IconChoice> {
	constructor(
		app: App,
		private readonly packs: readonly PackIcon[],
		private readonly onPick: (choice: IconChoice) => void,
	) {
		super(app);
		this.setPlaceholder(t('pickIcon'));
		// Each suggestion of a pack has to be read, so keep the list short.
		this.limit = 100;
	}

	getItems(): IconChoice[] {
		const fromPacks = this.packs.map((pack) => ({ id: pack.id, label: pack.label, pack }));
		const known = new Set(fromPacks.map((choice) => choice.id));
		const registered = getIconIds()
			.filter((id) => !known.has(id))
			.map((id) => ({ id, label: id, pack: null }));
		return [...fromPacks, ...registered];
	}

	getItemText(choice: IconChoice): string {
		return choice.label;
	}

	override renderSuggestion({ item }: FuzzyMatch<IconChoice>, element: HTMLElement): void {
		element.addClass('obsical-icon-suggestion');
		const icon = element.createSpan({ cls: 'obsical-marker' });
		if (item.pack) {
			preview(icon, item.pack).catch((error: unknown) => {
				console.warn(`Obsical could not read the icon ${item.label}`, error);
			});
		} else {
			setIcon(icon, item.id);
		}
		element.createSpan({ text: item.label });
	}

	onChooseItem(choice: IconChoice): void {
		this.onPick(choice);
	}
}
