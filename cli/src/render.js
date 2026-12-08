/**
 * How `hana` draws what the MCP server answers: a card (the words of a draft:
 * its title, its rows of label and value, what each was before, what is
 * missing, and who decides it) and a table, aligned by the columns each
 * character takes (`width.js`), so a Chinese label lines up with an English
 * one and a long value wraps under its own column.
 */
import { displayWidth, padEnd, wrap } from './width.js';

/**
 * A card as the MCP server words it (`src/lib/server/mcp/card-words.ts`).
 *
 * @typedef {{
 *   title: string;
 *   subtitle?: string;
 *   state?: string;
 *   rows: Array<{ field: string; label: string; value: string | null; was?: string | null; missing?: string }>;
 *   notes?: string[];
 *   decides?: string;
 * }} CardWords
 */

/** @typedef {{ bold(text: string): string; dim(text: string): string }} Style */

/** @type {Style} */
export const PLAIN = { bold: (text) => text, dim: (text) => text };

/** @type {Style} */
export const ANSI_STYLE = {
	bold: (text) => `\u001b[1m${text}\u001b[22m`,
	dim: (text) => `\u001b[2m${text}\u001b[22m`
};

/**
 * @param {CardWords} card
 * @param {{
 *   columns: number;
 *   style?: Style;
 *   words: { was(value: string): string; missing(why: string): string };
 * }} options
 * @returns {string[]}
 */
export function renderCard(card, options) {
	const style = options.style ?? PLAIN;
	const columns = Math.max(30, options.columns);
	/** @type {string[]} */
	const lines = [];
	for (const line of wrap(card.title, columns)) lines.push(style.bold(line));
	if (card.subtitle) for (const line of wrap(card.subtitle, columns)) lines.push(style.dim(line));
	if (card.state) lines.push(style.dim(card.state));

	const labelWidth = Math.min(
		Math.floor(columns / 3),
		Math.max(0, ...card.rows.map((row) => displayWidth(row.label)))
	);
	const valueWidth = columns - labelWidth - 4;
	for (const row of card.rows) {
		const labels = wrap(row.label, labelWidth);
		/** @type {string[]} */
		const values = [];
		if (row.missing) {
			values.push(...wrap(`— ${options.words.missing(row.missing)}`, valueWidth));
		} else {
			values.push(...wrap(row.value ?? '—', valueWidth));
		}
		// What the row is now, before the action changes it: said only when there is one, as the page says it.
		if (row.was) {
			values.push(...wrap(options.words.was(row.was), valueWidth).map((line) => style.dim(line)));
		}
		const height = Math.max(labels.length, values.length);
		for (let index = 0; index < height; index += 1) {
			const label = padEnd(labels[index] ?? '', labelWidth);
			lines.push(
				`  ${index < labels.length ? style.dim(label) : label}  ${values[index] ?? ''}`.trimEnd()
			);
		}
	}
	for (const note of card.notes ?? []) for (const line of wrap(note, columns)) lines.push(line);
	if (card.decides) for (const line of wrap(card.decides, columns)) lines.push(style.dim(line));
	return lines;
}

/** How many rows of a card wait for something: what `hana` counts as left to fill in. @param {CardWords} card */
export function missingCount(card) {
	return card.rows.filter((row) => row.missing).length;
}

/**
 * A table: every column but the last at the width of its widest cell, the last
 * wrapped in what is left of the terminal.
 *
 * @param {readonly string[]} header
 * @param {ReadonlyArray<readonly string[]>} rows
 * @param {{ columns: number; style?: Style }} options
 * @returns {string[]}
 */
export function renderTable(header, rows, options) {
	const style = options.style ?? PLAIN;
	const all = [header, ...rows];
	const count = header.length;
	const widths = header.map((_, column) =>
		Math.min(40, Math.max(...all.map((row) => displayWidth(row[column] ?? ''))))
	);
	const fixed = widths.slice(0, -1).reduce((sum, width) => sum + width + 2, 0);
	const lastWidth = Math.max(16, options.columns - fixed);
	/** @type {string[]} */
	const lines = [];
	all.forEach((row, rowIndex) => {
		const cells = row.map((cell, column) =>
			column === count - 1 ? wrap(cell ?? '', lastWidth) : wrap(cell ?? '', widths[column])
		);
		const height = Math.max(...cells.map((cell) => cell.length));
		for (let line = 0; line < height; line += 1) {
			const text = cells
				.map((cell, column) =>
					column === count - 1 ? (cell[line] ?? '') : padEnd(cell[line] ?? '', widths[column])
				)
				.join('  ')
				.trimEnd();
			lines.push(rowIndex === 0 ? style.bold(text) : text);
		}
	});
	return lines;
}
