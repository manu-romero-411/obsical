import assert from 'node:assert/strict';
import { test } from 'node:test';
import { strToU8, zipSync } from 'fflate';
import {
	iconizeName,
	iconNames,
	packIconId,
	readZipText,
	styleRules,
	zipPaths,
} from '../src/utils/icon-packs';
import { shortcodeName, splitMark } from '../src/utils/markers';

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

test('Iconize shortcodes match pack files', () => {
	assert.equal(iconizeName('my-assets', 'logo-white_nter'), 'MaLogoWhiteNter');
	assert.equal(iconizeName('font-awesome-solid', 'star'), 'FasStar');
	assert.equal(iconizeName('marcas', 'LogoWhiteNter'), 'MaLogoWhiteNter');
	assert.equal(shortcodeName(':MaLogoWhiteNter:'), 'MaLogoWhiteNter');
	assert.equal(shortcodeName(':smile:'), null);
	assert.deepEqual(splitMark(':MaLogo: Anniversary'), { mark: ':MaLogo:', rest: 'Anniversary' });
});

test('embedded styles are split and cannot load anything', () => {
	const css = '/* x */ .a, .b { fill: #f00; background: url(http://x/y) } @media print { }';
	assert.deepEqual(styleRules(css), [{ selector: '.a, .b', declarations: 'fill: #f00' }]);
	assert.equal(styleRules('.c{fill:url(#grad)}')[0]?.declarations, 'fill:url(#grad)');
});
