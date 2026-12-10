/** Persisted settings and their defaults. */

import { t } from './i18n';
import type { Weekday, WeekNumbering } from './utils/dates';
import type { MarkerDefinition } from './utils/markers';

export interface ObsicalSettings {
	folder: string;
	pathFormat: string;
	templatePath: string;
	confirmCreate: boolean;
	defaultView: 'week' | 'month' | 'year';
	/** Whether recurring items alone put a dot on a day of the year view. */
	yearDotRecurring: boolean;
	firstDay: Weekday;
	highlightWeekends: boolean;
	adjacentDays: boolean;
	weekNumbers: boolean;
	weekNumbering: WeekNumbering;
	markers: MarkerDefinition[];
	/** Folder of icon packs; empty means `icons` inside the configuration folder. */
	iconFolder: string;
	/** Content of the pack icons in use, by id, so that they never go missing. */
	icons: Record<string, string>;
	showEvents: boolean;
	/** Comma separated names of the level 2 headings that hold events. */
	eventSections: string;
	/** Events listed per day in the month view; 0 means all of them. */
	maxEvents: number;
	showHolidays: boolean;
	/** Path inside the daily notes folder; `{year}` is replaced. */
	holidaysPath: string;
	/** Sheet inside the daily notes folder that applies to every year. */
	globalSheetPath: string;
	/** Comma separated headings of the sheets that hold holidays. */
	holidaySections: string;
	showAnniversaries: boolean;
	/** Comma separated headings of the sheets that hold anniversaries. */
	anniversarySections: string;
	/** File with the recurring rules, inside the daily notes folder. */
	recurringPath: string;
	/** Note of each year with the rules for days off; `{year}` is replaced. */
	rulesPath: string;
	/** Comma separated headings of that note that hold the rules. */
	rulesSections: string;
}

export const DEFAULT_PATH_FORMAT = 'YYYY/MM/DD';
export const DEFAULT_HOLIDAYS_PATH = '{year}/_bank_holidays';
export const DEFAULT_RULES_PATH = '{year}/{year}';

/** Built on demand so that the default names follow the app language. */
export function defaultSettings(): ObsicalSettings {
	return {
		folder: 'Daily',
		pathFormat: DEFAULT_PATH_FORMAT,
		templatePath: '',
		confirmCreate: true,
		defaultView: 'month',
		yearDotRecurring: false,
		firstDay: 1,
		highlightWeekends: true,
		adjacentDays: true,
		weekNumbers: false,
		weekNumbering: 'iso',
		markers: [
			{ value: '⭐', label: t('markerHighlight') },
			{ value: '🏃', label: t('markerExercise') },
			{ value: '📚', label: t('markerStudy') },
			{ value: '💼', label: t('markerWork') },
			{ value: '🎉', label: t('markerParty') },
		],
		iconFolder: '',
		icons: {},
		showEvents: true,
		eventSections: t('defaultSections'),
		maxEvents: 3,
		showHolidays: true,
		holidaysPath: DEFAULT_HOLIDAYS_PATH,
		recurringPath: t('defaultRecurringPath'),
		globalSheetPath: t('defaultGlobalSheetPath'),
		holidaySections: t('defaultHolidaySections'),
		showAnniversaries: true,
		anniversarySections: t('defaultAnniversarySections'),
		rulesPath: DEFAULT_RULES_PATH,
		rulesSections: t('defaultRulesSections'),
	};
}
