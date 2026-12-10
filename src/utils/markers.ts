/**
 * Marker definitions and the `calendar-data` property format.
 *
 * A marker value is a literal emoji, `icon:<id>`, where `<id>` is any icon
 * registered in Obsidian, or an Iconize shortcode such as `:FasStar:`.
 */

export const PROPERTY_NAME = 'calendar-data';
export const ICON_PREFIX = 'icon:';

export interface MarkerDefinition {
	value: string;
	label: string;
}

const SHORTCODE = /^:([A-Z][^\s:]+):$/;

/** Icon name of a `:Name:` value, or null for any other value. */
export function shortcodeName(value: string): string | null {
	return SHORTCODE.exec(value)?.[1] ?? null;
}

const PICTOGRAPHIC = /\p{Extended_Pictographic}|\p{Regional_Indicator}|[#*0-9]️?⃣/u;

/** Split a hand-written string such as "🏃📚, icon:star" into marker values. */
function splitText(text: string): string[] {
	const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
	return text.split(/[\s,]+/u).flatMap((token) => {
		const graphemes = Array.from(segmenter.segment(token), (part) => part.segment);
		const onlyEmojis = graphemes.every((grapheme) => PICTOGRAPHIC.test(grapheme));
		return onlyEmojis ? graphemes : [token];
	});
}

/** Separate the leading emoji, `icon:<id>` or shortcode of a text from the rest. */
export function splitMark(text: string): { mark: string; rest: string } {
	const value = text.trim();
	const icon = /^(icon:\S+|:[A-Z][^\s:]+:)\s*(.*)$/.exec(value);
	if (icon) {
		return { mark: icon[1] ?? '', rest: icon[2] ?? '' };
	}
	const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
	let mark = '';
	for (const { segment } of segmenter.segment(value)) {
		// A plain digit is not a mark, although keycap emojis start with one.
		if (!PICTOGRAPHIC.test(segment)) {
			break;
		}
		mark += segment;
	}
	return { mark, rest: value.slice(mark.length).trim() };
}

/** Read the raw property value, tolerating lists, plain strings and junk. */
export function parseMarkerData(raw: unknown): string[] {
	let values: string[] = [];
	if (Array.isArray(raw)) {
		values = raw.filter((item): item is string => typeof item === 'string');
	} else if (typeof raw === 'string') {
		values = splitText(raw);
	}
	return [...new Set(values.map((value) => value.trim()).filter((value) => value !== ''))];
}

/**
 * Add or remove one marker. Configured markers keep the configured order and
 * values that are not configured are preserved after them.
 */
export function toggleMarker(
	current: readonly string[],
	value: string,
	enabled: boolean,
	definitions: readonly MarkerDefinition[],
): string[] {
	const selected = new Set(current);
	if (enabled) {
		selected.add(value);
	} else {
		selected.delete(value);
	}
	const known = definitions.map((definition) => definition.value).filter((v) => selected.has(v));
	const unknown = [...selected].filter((v) => !known.includes(v));
	return [...new Set([...known, ...unknown])];
}
