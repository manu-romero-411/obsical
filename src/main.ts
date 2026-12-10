/** Obsical: calendar views for daily notes. */

import { debounce, Plugin } from 'obsidian';
import { DailyNotes } from './data/daily-notes';
import { listPackIcons } from './data/icon-packs';
import { defaultSettings, type ObsicalSettings } from './settings';
import { type CalendarHost, ObsicalCalendar } from './ui/calendar';
import { registerContextMenus } from './ui/day-context-menu';
import { registerIcon } from './ui/icon-svg';
import { setShortcodeLoader } from './ui/marker-view';
import { ObsicalSettingTab } from './ui/settings-tab';
import { Shortcodes } from './ui/shortcodes';
import { parseBlock } from './utils/block-options';

export default class ObsicalPlugin extends Plugin implements CalendarHost {
	settings!: ObsicalSettings;
	readonly calendars = new Set<ObsicalCalendar>();
	readonly notes = new DailyNotes(this.app, () => this.settings);

	private readonly scheduleRefresh = debounce(
		() => {
			for (const calendar of this.calendars) {
				calendar.refresh();
			}
		},
		100,
		false,
	);

	override async onload(): Promise<void> {
		const stored = (await this.loadData()) as Partial<ObsicalSettings> | null;
		this.settings = { ...defaultSettings(), ...stored };
		for (const [id, content] of Object.entries(this.settings.icons)) {
			registerIcon(this, id, content);
		}
		this.loadShortcodes();
		registerContextMenus(this, this.app);
		this.addSettingTab(new ObsicalSettingTab(this.app, this));
		this.registerMarkdownCodeBlockProcessor('obsical', (source, element, context) => {
			context.addChild(new ObsicalCalendar(element, this, parseBlock(source)));
		});

		this.registerEvent(this.app.metadataCache.on('changed', this.scheduleRefresh));
		this.registerEvent(this.app.vault.on('delete', this.scheduleRefresh));
		this.registerEvent(this.app.vault.on('rename', this.scheduleRefresh));
		this.app.workspace.onLayoutReady(() => {
			// Registered late: Obsidian fires "create" for every file while loading.
			this.registerEvent(this.app.vault.on('create', this.scheduleRefresh));
			// Icon packs loaded by other plugins are available by now.
			this.scheduleRefresh();
		});
	}

	/** Resolve `:Name:` markers on demand and remember them in the settings. */
	private loadShortcodes(): void {
		const shortcodes = new Shortcodes(
			() => this.settings.iconFolder || `${this.app.vault.configDir}/icons`,
			(folder) => listPackIcons(this.app, folder),
			async (name, content) => {
				this.settings.icons[name] = content;
				registerIcon(this, name, content);
				await this.saveData(this.settings);
			},
		);
		setShortcodeLoader((name) => shortcodes.load(name));
		this.register(() => {
			setShortcodeLoader(null);
		});
	}

	async saveSettings(): Promise<void> {
		await this.saveData(this.settings);
		this.scheduleRefresh();
	}
}
