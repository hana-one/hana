/**
 * Text as a terminal lays it out: a Chinese, Japanese or Korean character, a
 * full-width form and most emoji take two columns, a combining mark and a
 * zero-width joiner none, everything else one (Unicode's East Asian Width,
 * the ranges a terminal draws wide). A card's labels and values are aligned by
 * this width, never by their length in code units.
 */

/** @type {ReadonlyArray<readonly [number, number]>} */
const WIDE = [
	[0x1100, 0x115f], // Hangul Jamo initials
	[0x231a, 0x231b],
	[0x2329, 0x232a],
	[0x23e9, 0x23ec],
	[0x23f0, 0x23f0],
	[0x23f3, 0x23f3],
	[0x25fd, 0x25fe],
	[0x2614, 0x2615],
	[0x2648, 0x2653],
	[0x267f, 0x267f],
	[0x2693, 0x2693],
	[0x26a1, 0x26a1],
	[0x26aa, 0x26ab],
	[0x26bd, 0x26be],
	[0x26c4, 0x26c5],
	[0x26ce, 0x26ce],
	[0x26d4, 0x26d4],
	[0x26ea, 0x26ea],
	[0x26f2, 0x26f3],
	[0x26f5, 0x26f5],
	[0x26fa, 0x26fa],
	[0x26fd, 0x26fd],
	[0x2705, 0x2705],
	[0x270a, 0x270b],
	[0x2728, 0x2728],
	[0x274c, 0x274c],
	[0x274e, 0x274e],
	[0x2753, 0x2755],
	[0x2757, 0x2757],
	[0x2795, 0x2797],
	[0x27b0, 0x27b0],
	[0x27bf, 0x27bf],
	[0x2b1b, 0x2b1c],
	[0x2b50, 0x2b50],
	[0x2b55, 0x2b55],
	[0x2e80, 0x303e], // CJK radicals, punctuation and the ideographic space
	[0x3041, 0x33ff], // kana, Bopomofo, Hangul compatibility, CJK strokes and compatibility
	[0x3400, 0x4dbf], // CJK extension A
	[0x4e00, 0x9fff], // CJK unified ideographs
	[0xa000, 0xa4cf], // Yi
	[0xa960, 0xa97f], // Hangul Jamo extended A
	[0xac00, 0xd7a3], // Hangul syllables
	[0xf900, 0xfaff], // CJK compatibility ideographs
	[0xfe10, 0xfe19], // vertical forms
	[0xfe30, 0xfe6f], // CJK compatibility forms, small forms
	[0xff00, 0xff60], // full-width forms
	[0xffe0, 0xffe6],
	[0x1f004, 0x1f004],
	[0x1f0cf, 0x1f0cf],
	[0x1f18e, 0x1f18e],
	[0x1f191, 0x1f19a],
	[0x1f200, 0x1f251],
	[0x1f300, 0x1f64f], // pictographs and emoticons
	[0x1f680, 0x1f6ff], // transport and map symbols
	[0x1f7e0, 0x1f7eb],
	[0x1f90c, 0x1f9ff], // supplemental symbols and pictographs
	[0x1fa70, 0x1faff],
	[0x20000, 0x3fffd] // CJK extensions B and on
];

/** @type {ReadonlyArray<readonly [number, number]>} */
const ZERO = [
	[0x0300, 0x036f], // combining diacritics
	[0x0483, 0x0489],
	[0x0591, 0x05bd],
	[0x1ab0, 0x1aff],
	[0x1dc0, 0x1dff],
	[0x200b, 0x200f], // zero-width space, joiners, direction marks
	[0x2028, 0x202e],
	[0x2060, 0x2064],
	[0x20d0, 0x20ff], // combining marks for symbols
	[0x3099, 0x309a], // combining kana voicing marks
	[0xfe00, 0xfe0f], // variation selectors
	[0xfe20, 0xfe2f],
	[0xfeff, 0xfeff],
	[0xe0100, 0xe01ef]
];

/**
 * @param {number} codePoint
 * @param {ReadonlyArray<readonly [number, number]>} ranges
 */
function within(codePoint, ranges) {
	let low = 0;
	let high = ranges.length - 1;
	while (low <= high) {
		const middle = (low + high) >> 1;
		const [from, to] = ranges[middle];
		if (codePoint < from) high = middle - 1;
		else if (codePoint > to) low = middle + 1;
		else return true;
	}
	return false;
}

/** The columns one character takes: 0, 1 or 2. @param {number} codePoint */
export function charWidth(codePoint) {
	if (codePoint === 0 || codePoint < 0x20 || (codePoint >= 0x7f && codePoint < 0xa0)) return 0;
	if (within(codePoint, ZERO)) return 0;
	return within(codePoint, WIDE) ? 2 : 1;
}

// The escape sequences a colour is written with (ESC, then `[`, numbers and `m`).
const ANSI = new RegExp(`${String.fromCharCode(0x1b)}\\[[0-9;]*m`, 'g');

/** The text without the escape sequences that colour it. @param {string} text */
export function stripAnsi(text) {
	return text.replace(ANSI, '');
}

/** The columns a line of text takes in a terminal. @param {string} text */
export function displayWidth(text) {
	let width = 0;
	for (const character of stripAnsi(text)) width += charWidth(character.codePointAt(0) ?? 0);
	return width;
}

/** The text with spaces after it to fill `width` columns. @param {string} text @param {number} width */
export function padEnd(text, width) {
	return text + ' '.repeat(Math.max(0, width - displayWidth(text)));
}

/**
 * The text cut into lines of at most `width` columns: at a space where one
 * falls inside the line, else between characters (a Chinese sentence and a
 * long code have no spaces). Its own line breaks are kept.
 *
 * @param {string} text
 * @param {number} width
 * @returns {string[]}
 */
export function wrap(text, width) {
	const columns = Math.max(1, width);
	/** @type {string[]} */
	const lines = [];
	for (const paragraph of text.split('\n')) {
		let line = '';
		let lineWidth = 0;
		/** @type {number} the length of `line` at its last space, or -1 */
		let lastSpace = -1;
		for (const character of paragraph) {
			const characterWidth = charWidth(character.codePointAt(0) ?? 0);
			if (lineWidth + characterWidth > columns && line !== '') {
				if (character === ' ') {
					lines.push(line);
					line = '';
					lineWidth = 0;
					lastSpace = -1;
					continue;
				}
				if (lastSpace > 0) {
					lines.push(line.slice(0, lastSpace).trimEnd());
					line = line.slice(lastSpace + 1);
				} else {
					lines.push(line);
					line = '';
				}
				lineWidth = displayWidth(line);
				lastSpace = -1;
			}
			if (character === ' ') lastSpace = line.length;
			line += character;
			lineWidth += characterWidth;
		}
		lines.push(line);
	}
	return lines;
}
