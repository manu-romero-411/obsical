/** Settings screen. */

import { type App, Notice, PluginSettingTab, Setting } from 'obsidian';
import { listPackIcons } from '../data/icon-packs';
import { locale, t } from '../i18n';
import type ObsicalPlugin from '../main';
import { DEFAULT_HOLIDAYS_PATH, DEFAULT_PATH_FORMAT, type ObsicalSettings } from '../settings';
import { todayDate, type Weekday, type WeekNumbering } from '../utils/dates';
import { ICON_PREFIX, type MarkerDefinition } from '../utils/markers';
import { type IconChoice, IconPickerModal } from './icon-picker';
import { iconContent, registerIcon } from './icon-svg';
import { renderMarker } from './marker-view';

type BooleanKey =
	| 'confirmCreate'
	| 'yearDotRecurring'
	| 'highlightWeekends'
	| 'adjacentDays'
	| 'weekNumbers'
	| 'showEvents'
	| 'showHolidays'
	| 'showAnniversaries';

export class ObsicalSettingTab extends PluginSettingTab {
	constructor(
		app: App,
		private readonly plugin: ObsicalPlugin,
	) {
		super(app, plugin);
	}

	override display(): void {
		this.containerEl.empty();
		this.displayNotes();
		this.displayCalendar();
		this.displayEvents();
		this.displayRecurring();
		this.displayHolidays();
		this.displayAnniversaries();
		this.displayRules();
		this.displayMarkers();
	}

	private get settings(): ObsicalSettings {
		return this.plugin.settings;
	}

	private save(): void {
		void this.plugin.saveSettings();
	}

	private get defaultIconFolder(): string {
		return `${this.app.vault.configDir}/icons`;
	}

	private async pickIcon(marker: MarkerDefinition): Promise<void> {
		const folder = this.settings.iconFolder || this.defaultIconFolder;
		try {
			const packs = await listPackIcons(this.app, folder);
			new IconPickerModal(this.app, packs, (choice) => {
				void this.useIcon(marker, choice);
			}).open();
		} catch (error) {
			this.reportIconError(error);
		}
	}

	/** Pack icons are copied into the settings, to work without the pack. */
	private async useIcon(marker: MarkerDefinition, choice: IconChoice): Promise<void> {
		try {
			if (choice.pack) {
				const content = iconContent(await choice.pack.read());
				if (!content) {
					throw new Error(choice.label);
				}
				this.settings.icons[choice.id] = content;
				registerIcon(this.plugin, choice.id, content);
			}
			marker.value = `${ICON_PREFIX}${choice.id}`;
			marker.label ||= choice.label.slice(choice.label.lastIndexOf('/') + 1).trim();
			this.saveAndRedraw();
		} catch (error) {
			this.reportIconError(error);
		}
	}

	private reportIconError(error: unknown): void {
		const message = error instanceof Error ? error.message : String(error);
		new Notice(t('iconError', { error: message }));
	}

	private displayNotes(): void {
		const { containerEl } = this;
		new Setting(containerEl)
			.setName(t('folderName'))
			.setDesc(t('folderDesc'))
			.addText((text) =>
				text.setValue(this.settings.folder).onChange((value) => {
					this.settings.folder = value.trim();
					this.save();
				}),
			);

		const format = new Setting(containerEl).setName(t('formatName'));
		const describe = (): void => {
			const example = this.plugin.notes.pathFor(todayDate());
			format.setDesc(t('formatDesc', { example }));
		};
		describe();
		format.addText((text) =>
			text.setValue(this.settings.pathFormat).onChange((value) => {
				this.settings.pathFormat = value.trim() || DEFAULT_PATH_FORMAT;
				describe();
				this.save();
			}),
		);

		new Setting(containerEl)
			.setName(t('templateName'))
			.setDesc(t('templateDesc'))
			.addText((text) =>
				text.setValue(this.settings.templatePath).onChange((value) => {
					this.settings.templatePath = value.trim();
					this.save();
				}),
			);
		this.addToggle('confirmCreate', t('confirmName'), t('confirmDesc'));
	}

	private addToggle(key: BooleanKey, name: string, description = ''): void {
		new Setting(this.containerEl)
			.setName(name)
			.setDesc(description)
			.addToggle((toggle) =>
				toggle.setValue(this.settings[key]).onChange((value) => {
					this.settings[key] = value;
					this.save();
				}),
			);
	}

	private displayCalendar(): void {
		const { containerEl } = this;
		new Setting(containerEl).setName(t('calendarHeading')).setHeading();
		new Setting(containerEl).setName(t('viewName')).addDropdown((dropdown) =>
			dropdown
				.addOptions({ month: t('month'), week: t('week'), year: t('year') })
				.setValue(this.settings.defaultView)
				.onChange((value) => {
					this.settings.defaultView = value as ObsicalSettings['defaultView'];
					this.save();
				}),
		);

		const formatter = new Intl.DateTimeFormat(locale(), { weekday: 'long', timeZone: 'UTC' });
		new Setting(containerEl).setName(t('firstDayName')).addDropdown((dropdown) => {
			for (let weekday = 0; weekday < 7; weekday++) {
				// 4 January 1970 was a Sunday.
				const name = formatter.format(new Date(Date.UTC(1970, 0, 4 + weekday)));
				dropdown.addOption(String(weekday), name);
			}
			dropdown.setValue(String(this.settings.firstDay)).onChange((value) => {
				this.settings.firstDay = Number(value) as Weekday;
				this.save();
			});
		});

		this.addToggle('highlightWeekends', t('weekendsName'));
		this.addToggle('yearDotRecurring', t('dotRecurringName'), t('dotRecurringDesc'));
		this.addToggle('adjacentDays', t('adjacentName'));
		this.addToggle('weekNumbers', t('weekNumbersName'));
		new Setting(containerEl).setName(t('numberingName')).addDropdown((dropdown) =>
			dropdown
				.addOptions({ iso: t('numberingIso'), january: t('numberingJanuary') })
				.setValue(this.settings.weekNumbering)
				.onChange((value) => {
					this.settings.weekNumbering = value as WeekNumbering;
					this.save();
				}),
		);
	}

	private displayEvents(): void {
		const { containerEl } = this;
		new Setting(containerEl).setName(t('eventsHeading')).setHeading();
		this.addToggle('showEvents', t('showEventsName'));
		new Setting(containerEl)
			.setName(t('sectionsName'))
			.setDesc(t('sectionsDesc'))
			.addText((text) =>
				text.setValue(this.settings.eventSections).onChange((value) => {
					this.settings.eventSections = value;
					this.save();
				}),
			);
		new Setting(containerEl).setName(t('maxEventsName')).addDropdown((dropdown) => {
			for (let amount = 1; amount <= 8; amount++) {
				dropdown.addOption(String(amount), String(amount));
			}
			dropdown
				.addOption('0', t('all'))
				.setValue(String(this.settings.maxEvents))
				.onChange((value) => {
					this.settings.maxEvents = Number(value);
					this.save();
				});
		});
	}

	private displayRecurring(): void {
		new Setting(this.containerEl)
			.setName(t('recurringName'))
			.setDesc(t('recurringDesc'))
			.addText((text) =>
				text.setValue(this.settings.recurringPath).onChange((value) => {
					this.settings.recurringPath = value.trim();
					this.save();
				}),
			);
	}

	private displayHolidays(): void {
		const { containerEl } = this;
		new Setting(containerEl).setName(t('holidaysHeading')).setHeading();
		this.addToggle('showHolidays', t('showHolidaysName'));
		new Setting(containerEl)
			.setName(t('holidaysPathName'))
			.setDesc(t('holidaysPathDesc'))
			.addText((text) =>
				text
					.setPlaceholder(DEFAULT_HOLIDAYS_PATH)
					.setValue(this.settings.holidaysPath)
					.onChange((value) => {
						this.settings.holidaysPath = value.trim();
						this.save();
					}),
			);
		this.addText('globalSheetPath', t('globalSheetName'), t('globalSheetDesc'));
		this.addText('holidaySections', t('holidaySectionsName'), t('holidaySectionsDesc'));
	}

	private displayAnniversaries(): void {
		this.addToggle('showAnniversaries', t('showAnniversariesName'));
		this.addText(
			'anniversarySections',
			t('anniversarySectionsName'),
			t('anniversarySectionsDesc'),
		);
	}

	private displayRules(): void {
		new Setting(this.containerEl)
			.setName(t('rulesHeading'))
			.setDesc(t('rulesDesc'))
			.setHeading();
		this.addText('rulesPath', t('rulesPathName'), t('rulesPathDesc'));
		this.addText('rulesSections', t('rulesSectionsName'), t('rulesSectionsDesc'));
	}

	private addText(
		key:
			| 'globalSheetPath'
			| 'holidaySections'
			| 'anniversarySections'
			| 'rulesPath'
			| 'rulesSections',
		name: string,
		description: string,
	): void {
		new Setting(this.containerEl)
			.setName(name)
			.setDesc(description)
			.addText((text) =>
				text.setValue(this.settings[key]).onChange((value) => {
					this.settings[key] = value;
					this.save();
				}),
			);
	}

	private displayMarkers(): void {
		const { containerEl } = this;
		new Setting(containerEl)
			.setName(t('markersHeading'))
			.setDesc(t('markersDesc'))
			.setHeading();
		new Setting(containerEl)
			.setName(t('iconFolderName'))
			.setDesc(t('iconFolderDesc'))
			.addText((text) =>
				text
					.setPlaceholder(this.defaultIconFolder)
					.setValue(this.settings.iconFolder)
					.onChange((value) => {
						this.settings.iconFolder = value.trim();
						this.save();
					}),
			);
		this.settings.markers.forEach((marker, index) => {
			this.displayMarker(marker, index);
		});
		new Setting(containerEl).addButton((button) =>
			button.setButtonText(t('addMarker')).onClick(() => {
				this.settings.markers.push({ value: '', label: '' });
				this.saveAndRedraw();
			}),
		);
	}

	private displayMarker(marker: MarkerDefinition, index: number): void {
		const row = new Setting(this.containerEl);
		row.settingEl.addClass('obsical-marker-setting');
		const preview = row.nameEl.createSpan();
		const updatePreview = (): void => {
			preview.empty();
			renderMarker(preview, marker.value);
		};
		updatePreview();

		row.addText((text) =>
			text
				.setPlaceholder(t('markerValue'))
				.setValue(marker.value)
				.onChange((value) => {
					marker.value = value.trim();
					updatePreview();
					this.save();
				}),
		);
		row.addText((text) =>
			text
				.setPlaceholder(t('markerLabel'))
				.setValue(marker.label)
				.onChange((value) => {
					marker.label = value;
					this.save();
				}),
		);
		row.addExtraButton((button) =>
			button
				.setIcon('shapes')
				.setTooltip(t('pickIcon'))
				.onClick(() => {
					void this.pickIcon(marker);
				}),
		);
		this.addMoveButton(row, 'arrow-up', t('moveUp'), index, index - 1);
		this.addMoveButton(row, 'arrow-down', t('moveDown'), index, index + 1);
		row.addExtraButton((button) =>
			button
				.setIcon('trash-2')
				.setTooltip(t('remove'))
				.onClick(() => {
					this.settings.markers.splice(index, 1);
					this.saveAndRedraw();
				}),
		);
	}

	private addMoveButton(
		row: Setting,
		icon: string,
		tooltip: string,
		from: number,
		to: number,
	): void {
		row.addExtraButton((button) =>
			button
				.setIcon(icon)
				.setTooltip(tooltip)
				.setDisabled(to < 0 || to >= this.settings.markers.length)
				.onClick(() => {
					const [moved] = this.settings.markers.splice(from, 1);
					if (moved) {
						this.settings.markers.splice(to, 0, moved);
						this.saveAndRedraw();
					}
				}),
		);
	}

	private saveAndRedraw(): void {
		this.save();
		this.display();
	}
}
