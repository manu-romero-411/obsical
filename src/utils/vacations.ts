/** Recognition of the markers that stand for days off. No Obsidian imports. */

import type { MarkerDefinition } from './markers';

const VACATION =
	/\b(vacaciones|vacacion|vacas|vacation|vacations|holiday|holidays|pto|dia libre|dias libres|day off|days off|time off|annual leave|asuntos propios)\b/;

/** Lower-case a text and drop its diacritics. */
export function fold(text: string): string {
	return text
		.normalize('NFD')
		.replace(/\p{Diacritic}/gu, '')
		.toLowerCase()
		.trim();
}

/** Ignore the emoji variation selector, which is often lost when typing. */
export function markKey(value: string): string {
	return value.replace(/️/g, '');
}

export function isVacationLabel(label: string): boolean {
	return VACATION.test(fold(label).replace(/\s+/g, ' '));
}

/** Keys of the configured markers whose name stands for days off. */
export function vacationMarks(definitions: readonly MarkerDefinition[]): Set<string> {
	return new Set(
		definitions
			.filter((definition) => isVacationLabel(definition.label))
			.map((definition) => markKey(definition.value)),
	);
}
