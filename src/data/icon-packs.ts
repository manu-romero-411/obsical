/** Icons of the packs stored in the vault, usually in `.obsidian/icons`. */

import { type App, normalizePath } from 'obsidian';
import { iconizeName, iconNames, packIconId, readZipText, zipPaths } from '../utils/icon-packs';

export interface PackIcon {
	id: string;
	/** Name used in `:Name:` shortcodes. */
	shortcode: string;
	/** Pack and icon name, for searching. */
	label: string;
	/** SVG source of the icon. */
	read(): Promise<string>;
}

function baseName(path: string): string {
	return path.slice(path.lastIndexOf('/') + 1);
}

function packIcons(
	pack: string,
	paths: readonly string[],
	read: (path: string) => Promise<string>,
): PackIcon[] {
	return Array.from(iconNames(paths), ([path, name]) => ({
		id: packIconId(pack, name),
		shortcode: iconizeName(pack, baseName(path).slice(0, -'.svg'.length)),
		label: `${pack} / ${name}`,
		read: () => read(path),
	}));
}

async function filesUnder(app: App, folder: string): Promise<string[]> {
	const { files, folders } = await app.vault.adapter.list(folder);
	const nested = await Promise.all(folders.map((child) => filesUnder(app, child)));
	return [...files, ...nested.flat()];
}

/** Every icon of the zip files and folders found in the given folder. */
export async function listPackIcons(app: App, folder: string): Promise<PackIcon[]> {
	const { adapter } = app.vault;
	const root = normalizePath(folder);
	if (!(await adapter.exists(root))) {
		return [];
	}
	const { files, folders } = await adapter.list(root);
	const icons: PackIcon[] = [];
	const zipped = new Set<string>();
	for (const file of files.filter((path) => path.toLowerCase().endsWith('.zip'))) {
		const pack = baseName(file).slice(0, -'.zip'.length);
		try {
			const zip = new Uint8Array(await adapter.readBinary(file));
			icons.push(
				...packIcons(pack, zipPaths(zip), (path) =>
					Promise.resolve(readZipText(zip, path)),
				),
			);
			zipped.add(pack);
		} catch (error) {
			console.warn(`Obsical could not read the icon pack ${file}`, error);
		}
	}
	// A folder next to a zip of the same name only holds copies of the icons in use.
	for (const child of folders.filter((path) => !zipped.has(baseName(path)))) {
		const paths = await filesUnder(app, child);
		icons.push(...packIcons(baseName(child), paths, (path) => adapter.read(path)));
	}
	return icons;
}
