/**
 * A command line as `hana` reads it: the words of the command (`draft new
 * class_cancel`), its flags (`--store eds`, `--store=eds`, `--submit`) and
 * the fields of an action's input written as `name=value`. A field's value is
 * read as JSON when it is a number, true, false, null, a quoted string, an
 * array or an object, and as text otherwise; a dotted name writes inside an
 * object (`title.en=Salsa` is `{ title: { en: 'Salsa' } }`). After `--`
 * everything is a word.
 */

/** Flags that take no value. */
export const BOOLEAN_FLAGS = new Set([
	'all',
	'edit',
	'help',
	'json',
	'no-preview',
	'paste',
	'submit',
	'version'
]);

const FIELD = /^([A-Za-z_][A-Za-z0-9_]*(?:\.[A-Za-z0-9_]+)*)=(.*)$/s;
const JSON_LIKE = /^(?:-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null|".*"|\[.*\]|\{.*\})$/s;

/**
 * @typedef {{
 *   words: string[];
 *   flags: Record<string, string | true>;
 *   fields: Record<string, unknown>;
 * }} ParsedArgs
 */

/** A field's value: JSON when it reads as JSON, else the text as typed. @param {string} raw */
export function fieldValue(raw) {
	if (!JSON_LIKE.test(raw)) return raw;
	try {
		return JSON.parse(raw);
	} catch {
		return raw;
	}
}

/**
 * Sets `value` at a dotted path inside `target`, making the objects on the way.
 *
 * @param {Record<string, unknown>} target
 * @param {string} path
 * @param {unknown} value
 */
export function setField(target, path, value) {
	const keys = path.split('.');
	/** @type {Record<string, unknown>} */
	let node = target;
	for (const key of keys.slice(0, -1)) {
		const next = node[key];
		if (typeof next !== 'object' || next === null || Array.isArray(next)) {
			/** @type {Record<string, unknown>} */
			const made = {};
			node[key] = made;
			node = made;
		} else {
			node = /** @type {Record<string, unknown>} */ (next);
		}
	}
	node[keys[keys.length - 1]] = value;
}

/** @param {readonly string[]} argv @returns {ParsedArgs} */
export function parseArgs(argv) {
	/** @type {ParsedArgs} */
	const parsed = { words: [], flags: {}, fields: {} };
	for (let index = 0; index < argv.length; index += 1) {
		const token = argv[index];
		if (token === '--') {
			parsed.words.push(...argv.slice(index + 1));
			break;
		}
		if (token.startsWith('--') && token.length > 2) {
			const body = token.slice(2);
			const equals = body.indexOf('=');
			if (equals > 0) {
				parsed.flags[body.slice(0, equals)] = body.slice(equals + 1);
			} else if (BOOLEAN_FLAGS.has(body)) {
				parsed.flags[body] = true;
			} else if (index + 1 < argv.length && !argv[index + 1].startsWith('--')) {
				parsed.flags[body] = argv[index + 1];
				index += 1;
			} else {
				parsed.flags[body] = true;
			}
			continue;
		}
		if (token === '-h') {
			parsed.flags.help = true;
			continue;
		}
		const field = FIELD.exec(token);
		if (field) {
			setField(parsed.fields, field[1], fieldValue(field[2]));
			continue;
		}
		parsed.words.push(token);
	}
	return parsed;
}

/** A flag's text value, or undefined when it was not given or given bare. @param {ParsedArgs} args @param {string} name */
export function flagText(args, name) {
	const value = args.flags[name];
	return typeof value === 'string' && value !== '' ? value : undefined;
}
