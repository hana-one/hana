/**
 * `hana mcp`: Hana's MCP server for a program on this computer (Claude Code,
 * Codex, an editor) that speaks MCP over stdio. Each line on stdin is one
 * JSON-RPC message (or batch), posted to Hana in the order it came; each
 * answer is one line on stdout, and a notification gets none. Nothing else is
 * written to stdout but the server's own notification that its tools changed:
 * what `hana` says goes to stderr.
 *
 * It starts whether or not the person is signed in, and never stops for it
 * (`npx -y @hana-one/cli mcp` is what a directory's install runs): signed out
 * it is a visitor's (the reads every store shows anyone) with one tool of its
 * own, `sign_in`, which opens the person's browser at Hana's sign-in and
 * answers at once; once they accept, the person's own tools are there and the
 * program is told the list changed. A sign-in that ends (refused even after a
 * refresh) puts it back to a visitor's, and the program is told the same.
 */
import { createInterface } from 'node:readline';

import { CliError } from './oauth.js';

/** @typedef {import('./mcp-client.js').McpClient} McpClient */

/**
 * The person's sign-in as `hana mcp` holds it.
 *
 * @typedef {{
 *   signedIn: () => boolean;
 *   signIn: () => Promise<{ url: string; opened: boolean; done: Promise<void> }>;
 *   signOut: () => Promise<void>;
 * }} Account
 */

/** The tool `hana mcp` answers itself while nobody is signed in. */
export const SIGN_IN_TOOL = Object.freeze({
	name: 'sign_in',
	title: 'Sign in to Hana',
	description:
		"Sign in to Hana as the person at this computer, in their browser. Until then only what every store shows anyone can be read. Answers the address it opened (give it to the person if no browser opened); once they accept there, the person's own tools appear: their stores, orders, passes and classes, and a store's work for its Owners and staff.",
	inputSchema: { type: 'object', properties: {} },
	annotations: {
		title: 'Sign in to Hana',
		readOnlyHint: false,
		destructiveHint: false,
		openWorldHint: true
	}
});

const SIGNED_OUT_NOTE =
	' Nobody is signed in to Hana yet: call sign_in to sign the person in, and their own tools appear.';
const SIGN_IN_FIRST = 'Sign in first: call sign_in, then call this again once the person accepted.';
const SIGN_IN_ENDED = 'The sign-in to Hana ended: call sign_in to sign the person in again.';
const TOOLS_CHANGED = { jsonrpc: '2.0', method: 'notifications/tools/list_changed' };

/** @param {unknown} value @returns {value is Record<string, any>} */
function isRecord(value) {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** A JSON-RPC error for the message, or null for a notification. @param {unknown} message @param {number} code @param {string} text */
function failureFor(message, code, text) {
	if (Array.isArray(message)) return { jsonrpc: '2.0', id: null, error: { code, message: text } };
	const record = isRecord(message) ? message : null;
	if (record && !('id' in record)) return null;
	return { jsonrpc: '2.0', id: record?.id ?? null, error: { code, message: text } };
}

/** A tool's answer in words, which the program hands its model. @param {unknown} id @param {string} text @param {boolean} isError */
function toolAnswer(id, text, isError) {
	return { jsonrpc: '2.0', id, result: { content: [{ type: 'text', text }], isError } };
}

/** A refusal said to the model for a tool call, else as a JSON-RPC error. @param {unknown} message @param {string} text */
function refusalFor(message, text) {
	if (isRecord(message) && message.method === 'tools/call' && 'id' in message) {
		return toolAnswer(message.id, text, true);
	}
	return failureFor(message, -32603, text);
}

/**
 * @param {{
 *   input: NodeJS.ReadableStream;
 *   write: (line: string) => void;
 *   client: Pick<McpClient, 'post'>;
 *   account?: Account;
 * }} options
 *   `account`: the person's sign-in, which `hana mcp` keeps; without it every
 *   message is posted as it came.
 * @returns {Promise<void>} once stdin closed and every message was answered
 */
export async function runStdioServer(options) {
	const { account } = options;
	const send = (/** @type {unknown} */ body) => options.write(JSON.stringify(body));

	/** Whether the program read the tools yet: told they changed only once it has. */
	let listed = false;

	/** Whether the error is the client's of that code. @param {unknown} error @param {string} code */
	const failedFor = (error, code) => error instanceof CliError && error.code === code;

	/**
	 * The server's answer to the message. A visitor's call of a tool only a
	 * signed-in app may use is refused in words that say how to sign in; a
	 * sign-in that ended is forgotten, the program told its tools changed, and
	 * the message posted again as a visitor's.
	 *
	 * @param {unknown} message
	 */
	async function posted(message) {
		try {
			return (await options.client.post(message)).body;
		} catch (error) {
			if (!account) throw error;
			if (failedFor(error, 'not_signed_in')) return refusalFor(message, SIGN_IN_FIRST);
			if (!failedFor(error, 'session_ended')) throw error;
		}
		await account.signOut();
		if (listed) send(TOOLS_CHANGED);
		try {
			return (await options.client.post(message)).body;
		} catch (error) {
			if (failedFor(error, 'not_signed_in')) return refusalFor(message, SIGN_IN_ENDED);
			throw error;
		}
	}

	/** One message's answer, or null for none. @param {unknown} message */
	async function answer(message) {
		const single = isRecord(message) ? message : null;
		if (account && single?.method === 'tools/call' && single.params?.name === SIGN_IN_TOOL.name) {
			return signIn(single.id);
		}
		const body = await posted(message);
		if (!account || !single || !isRecord(body) || !isRecord(body.result)) return body;
		const result = body.result;
		if (single.method === 'initialize') {
			// The tools change when the person signs in or out, and the program is told so.
			result.capabilities = {
				...result.capabilities,
				tools: { ...result.capabilities?.tools, listChanged: true }
			};
			if (!account.signedIn())
				result.instructions = `${result.instructions ?? ''}${SIGNED_OUT_NOTE}`;
		}
		if (single.method === 'tools/list' && Array.isArray(result.tools)) {
			listed = true;
			if (!account.signedIn()) result.tools = [...result.tools, SIGN_IN_TOOL];
		}
		return body;
	}

	/** Opens the person's browser at Hana's sign-in and answers at once. @param {unknown} id */
	async function signIn(id) {
		if (!account) return null;
		if (account.signedIn()) {
			return toolAnswer(
				id,
				'The person is signed in to Hana already: their tools are listed.',
				false
			);
		}
		let started;
		try {
			started = await account.signIn();
		} catch (error) {
			const why = error instanceof Error ? error.message : String(error);
			return toolAnswer(id, `The sign-in to Hana could not start: ${why}`, true);
		}
		started.done.then(
			() => send(TOOLS_CHANGED),
			() => {
				// Said by the sign-in itself, on stderr; the next sign_in starts anew.
			}
		);
		return toolAnswer(
			id,
			started.opened
				? `The person's browser opened Hana's sign-in at ${started.url} — once they accept there, their own tools appear (the tool list changes). If no browser opened, give them that address.`
				: `Give the person this address to sign in to Hana in their browser: ${started.url} — once they accept there, their own tools appear (the tool list changes).`,
			false
		);
	}

	const lines = createInterface({ input: options.input, crlfDelay: Infinity });
	for await (const line of lines) {
		if (line.trim() === '') continue;
		let message;
		try {
			message = JSON.parse(line);
		} catch {
			send({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } });
			continue;
		}
		try {
			const body = await answer(message);
			if (body !== null) send(body);
		} catch (error) {
			const failure = failureFor(
				message,
				-32603,
				error instanceof Error ? error.message : String(error)
			);
			if (failure) send(failure);
		}
	}
}
