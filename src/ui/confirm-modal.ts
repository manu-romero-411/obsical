/** Confirmation dialog shown before creating a note. */

import { type App, Modal, Setting } from 'obsidian';
import { t } from '../i18n';

export class ConfirmCreateModal extends Modal {
	constructor(
		app: App,
		private readonly path: string,
		private readonly onConfirm: () => void,
		private readonly title = t('createTitle'),
	) {
		super(app);
	}

	override onOpen(): void {
		this.setTitle(this.title);
		this.contentEl.createEl('p', { text: t('createMessage', { path: this.path }) });
		new Setting(this.contentEl)
			.addButton((button) =>
				button.setButtonText(t('cancel')).onClick(() => {
					this.close();
				}),
			)
			.addButton((button) =>
				button
					.setButtonText(t('create'))
					.setCta()
					.onClick(() => {
						this.close();
						this.onConfirm();
					}),
			);
	}

	override onClose(): void {
		this.contentEl.empty();
	}
}
