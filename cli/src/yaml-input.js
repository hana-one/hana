/**
 * An action's input as `hana draft edit` and `hana draft new --edit` hand it to
 * the person's editor: YAML, with a comment above saying what to do, and for a
 * new draft every field of the action's input schema with its description, its
 * value empty. What comes back is read as YAML (JSON is YAML too); a field
 * left empty is left out, and a file emptied of everything saves nothing.
 */
import { parse, stringify } from 'yaml';

import { wrap } from './width.js';

/** The fields Hana's MCP server adds to a tool beside the action's own: the command fills them. */
const HOST_FIELDS = new Set(['store', 'submit', 'draftId', 'replayKey']);

/** @param {string} text */
function commentLines(text) {
	return wrap(text, 76).map((line) => `# ${line}`.trimEnd());
}

/** @param {string} header @param {unknown} input */
export function inputToYaml(header, input) {
	return `${commentLines(header).join('\n')}\n${stringify(input)}`;
}

/**
 * A new draft's input to fill in: each field of the schema, the required ones
 * first, its description as a comment.
 *
 * @param {string} header
 * @param {{ properties?: Record<string, { description?: string }>; required?: string[] }} schema
 */
export function inputTemplate(header, schema) {
	const required = new Set(schema.required ?? []);
	const names = Object.keys(schema.properties ?? {})
		.filter((name) => !HOST_FIELDS.has(name))
		.toSorted((a, b) => Number(required.has(b)) - Number(required.has(a)));
	/** @type {string[]} */
	const lines = commentLines(header);
	for (const name of names) {
		const description = schema.properties?.[name]?.description;
		lines.push('');
		if (description) lines.push(...commentLines(`${description}${required.has(name) ? ' *' : ''}`));
		else if (required.has(name)) lines.push('# *');
		lines.push(`${name}:`);
	}
	return `${lines.join('\n')}\n`;
}

/**
 * The input the person wrote, without the fields they left empty; null when
 * they left nothing.
 *
 * @param {string} text
 * @returns {Record<string, unknown> | null}
 */
export function yamlToInput(text) {
	const value = parse(text);
	if (value === null || value === undefined) return null;
	if (typeof value !== 'object' || Array.isArray(value)) {
		throw new SyntaxError('The input is a set of name: value lines');
	}
	const input = Object.fromEntries(
		Object.entries(/** @type {Record<string, unknown>} */ (value)).filter(
			([, field]) => field !== null && field !== undefined
		)
	);
	return Object.keys(input).length > 0 ? input : null;
}
