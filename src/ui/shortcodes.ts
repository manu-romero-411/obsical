/** Looks up the icons written as shortcodes in the packs of the vault. */

import type { PackIcon } from '../data/icon-packs';
import { iconContent } from './icon-svg';

export class Shortcodes {
	private readonly results = new Map<string, Promise<boolean>>();
	/** Listing shared by the requests in progress, then released with its zips. */
	private listing: Promise<PackIcon[]> | null = null;
	private pending = 0;
	private folder = '';

	constructor(
		private readonly iconFolder: () => string,
		private readonly list: (folder: string) => Promise<PackIcon[]>,
		private readonly keep: (name: string, content: string) => Promise<void>,
	) {}

	load(name: string): Promise<boolean> {
		const folder = this.iconFolder();
		if (folder !== this.folder) {
			this.folder = folder;
			this.listing = null;
			this.results.clear();
		}
		let result = this.results.get(name);
		if (!result) {
			result = this.find(name);
			this.results.set(name, result);
		}
		return result;
	}

	private async find(name: string): Promise<boolean> {
		this.pending++;
		try {
			this.listing ??= this.list(this.folder);
			const icon = (await this.listing).find((item) => item.shortcode === name);
			const content = icon ? iconContent(await icon.read()) : null;
			if (content) {
				await this.keep(name, content);
			}
			return content !== null;
		} catch (error) {
			console.warn(`Obsical could not load the icon :${name}:`, error);
			return false;
		} finally {
			if (--this.pending === 0) {
				this.listing = null;
			}
		}
	}
}
