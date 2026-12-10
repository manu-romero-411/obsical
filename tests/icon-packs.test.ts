import assert from 'node:assert/strict';
import { test } from 'node:test';
import { strToU8, zipSync } from 'fflate';
import { iconNames, packIconId, readZipText, zipPaths } from '../src/utils/icon-packs';

test('icons of a zip are listed and read one by one', () => {
	const zip = zipSync({
		'pack/solid/star.svg': strToU8('<svg>solid</svg>'),
		'pack/regular/star.svg': strToU8('<svg>regular</svg>'),
		'pack/regular/Bell.SVG': strToU8('<svg/>'),
		'__MACOSX/pack/._star.svg': strToU8('junk'),
		'pack/LICENSE.txt': strToU8('text'),
	});
	const names = iconNames(zipPaths(zip));
	assert.deepEqual([...names.values()].sort(), ['Bell', 'regular/star', 'solid/star']);
	assert.equal(readZipText(zip, 'pack/solid/star.svg'), '<svg>solid</svg>');
	assert.equal(readZipText(zip, 'missing.svg'), '');
});

test('icon ids are safe class names', () => {
	assert.equal(packIconId('Font Awesome', 'solid/Árbol_2'), 'obsical-font-awesome-solid-arbol-2');
});
