/**
 * Naming and zip access for icon packs: folders or zip files of SVG icons, as
 * kept in `.obsidian/icons` by several icon plugins. No Obsidian imports.
 */

import { strFromU8, unzipSync } from 'fflate';

function isSvg(path: string): boolean {
	const file = path.slice(path.lastIndexOf('/') + 1);
	// macOS adds hidden "._name.svg" entries to its zip files.
	return !file.startsWith('.') && file.toLowerCase().endsWith('.svg');
}

function slug(text: string): string {
	return text
		.normalize('NFD')
		.replace(/\p{Diacritic}/gu, '')
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-|-$/g, '');
}

export function packIconId(pack: string, name: string): string {
	return `obsical-${slug(pack)}-${slug(name)}`;
}

/**
 * Names of the icons of a pack by their path. A file name found in several
 * folders (solid and regular styles) is preceded by its folder.
 */
export function iconNames(paths: readonly string[]): Map<string, string> {
	const svgs = paths.filter(isSvg).map((path) => {
		const parts = path.split('/');
		const name = (parts.pop() ?? '').slice(0, -'.svg'.length);
		return { path, name, parent: parts.pop() ?? '' };
	});
	const seen = new Map<string, number>();
	for (const { name } of svgs) {
		seen.set(name, (seen.get(name) ?? 0) + 1);
	}
	return new Map(
		svgs.map(({ path, name, parent }) => [
			path,
			(seen.get(name) ?? 0) > 1 && parent !== '' ? `${parent}/${name}` : name,
		]),
	);
}

/** Paths of the files in a zip, without decompressing any of them. */
export function zipPaths(zip: Uint8Array): string[] {
	const paths: string[] = [];
	unzipSync(zip, {
		filter: (file) => {
			paths.push(file.name);
			return false;
		},
	});
	return paths;
}

export function readZipText(zip: Uint8Array, path: string): string {
	const data = unzipSync(zip, { filter: (file) => file.name === path })[path];
	return data ? strFromU8(data) : '';
}
