/**
 * `hana` as a client of Hana's MCP server (`POST /api/mcp`, JSON-RPC 2.0 over
 * stateless HTTP): every call carries the person's access token, refreshed a
 * minute before it ends and once more when the server refuses it, or none at
 * all for a visitor nobody signed in as (the reads for anyone), and asks for
 * the person's language (`Accept-Language`), in which the server words its
 * cards. The server keeps no session, so a call needs no `initialize` first;
 * `hana mcp` forwards a program's own `initialize` like any other message.
 */
import { CliError, MCP_PATH, refreshTokens } from './oauth.js';

export const PROTOCOL_VERSION = '2025-06-18';

/**
 * @typedef {import('./oauth.js').Fetch} Fetch
 * @typedef {import('./config.js').Credential} Credential
 * @typedef {{
 *   content?: Array<{ type: string; text?: string }>;
 *   structuredContent?: Record<string, unknown>;
 *   isError?: boolean;
 * }} ToolResult
 * @typedef {{
 *   name: string;
 *   description: string;
 *   inputSchema: { properties?: Record<string, { description?: string; type?: string | string[] }>; required?: string[] };
 *   annotations?: { readOnlyHint?: boolean };
 * }} Tool
 */

/**
 * The person's sign-in at one server: its access token, refreshed when it is
 * about to end, the new tokens kept through `save`.
 *
 * @param {{
 *   credential: Credential;
 *   fetch: Fetch;
 *   now: () => number;
 *   save: (credential: Credential) => Promise<void>;
 * }} options
 */
export function createSession(options) {
	let credential = options.credential;
	/** @type {Promise<string> | null} */
	let refreshing = null;
	const refresh = () =>
		(refreshing ??= refreshTokens({
			tokenEndpoint: credential.tokenEndpoint,
			clientId: credential.clientId,
			refreshToken: credential.refreshToken,
			fetch: options.fetch,
			now: options.now
		})
			.then(async (tokens) => {
				credential = { ...credential, ...tokens };
				await options.save(credential);
				return credential.accessToken;
			})
			.finally(() => {
				refreshing = null;
			}));
	return {
		/** An access token with a minute left at least. */
		async token() {
			return credential.expiresAt - options.now() > 60_000 ? credential.accessToken : refresh();
		},
		refresh
	};
}

/** @typedef {ReturnType<typeof createSession>} Session */

/**
 * @param {{ origin: string; fetch: Fetch; session: Session | null; locale: string }} options
 *   `session` null: a visitor, whose call of a tool only a signed-in app may use
 *   is refused `not_signed_in`.
 */
export function createMcpClient(options) {
	const endpoint = `${options.origin}${MCP_PATH}`;
	let nextId = 1;

	/**
	 * Posts one body as the person; a 401 refreshes the token once and posts
	 * again. A visitor's is posted with no token, and a 401 is a tool it may not
	 * use. Answers the status and the parsed body (null for 202).
	 *
	 * @param {unknown} body
	 * @returns {Promise<{ status: number; body: unknown }>}
	 */
	async function post(body) {
		const send = async (/** @type {string | null} */ token) => {
			try {
				return await options.fetch(endpoint, {
					method: 'POST',
					headers: {
						...(token ? { authorization: `Bearer ${token}` } : {}),
						'content-type': 'application/json',
						accept: 'application/json, text/event-stream',
						'accept-language': options.locale,
						'mcp-protocol-version': PROTOCOL_VERSION
					},
					body: JSON.stringify(body)
				});
			} catch (error) {
				throw new CliError('unreachable', error instanceof Error ? error.message : String(error));
			}
		};
		const session = options.session;
		if (!session) {
			const response = await send(null);
			if (response.status === 401) throw new CliError('not_signed_in', 'not signed in');
			return answered(response);
		}
		let response = await send(await session.token());
		if (response.status === 401) response = await send(await session.refresh());
		if (response.status === 401) throw new CliError('session_ended', 'refused');
		return answered(response);
	}

	/** The status and the parsed body of an answer (null for 202). @param {Response} response */
	async function answered(response) {
		if (response.status === 202) return { status: 202, body: null };
		let parsed = null;
		try {
			parsed = await response.json();
		} catch {
			// Answered below by its status.
		}
		if (!response.ok && parsed === null) {
			throw new CliError('unreachable', `HTTP ${response.status}`);
		}
		return { status: response.status, body: parsed };
	}

	/** @param {string} method @param {Record<string, unknown>} params */
	async function request(method, params) {
		const id = nextId++;
		const { body } = await post({ jsonrpc: '2.0', id, method, params });
		const answer = /** @type {{ result?: unknown; error?: { message?: string }; } | null} */ (body);
		if (!answer || answer.error || answer.result === undefined) {
			throw new CliError(
				'refused',
				answer?.error?.message ?? (answer && 'error' in answer ? 'refused' : 'no answer')
			);
		}
		return answer.result;
	}

	return {
		/** Whether its calls are the signed-in person's, not a visitor's. */
		signedIn: options.session !== null,
		post,
		/** @returns {Promise<Tool[]>} */
		async listTools() {
			const result = /** @type {{ tools?: Tool[] }} */ (await request('tools/list', {}));
			return result.tools ?? [];
		},
		/**
		 * A tool's structured answer; a refusal (`ok: false`) is answered, not thrown.
		 *
		 * @param {string} name
		 * @param {Record<string, unknown>} args
		 * @returns {Promise<Record<string, unknown>>}
		 */
		async callTool(name, args) {
			const result = /** @type {ToolResult} */ (
				await request('tools/call', { name, arguments: args })
			);
			if (result.structuredContent) return result.structuredContent;
			const text = result.content?.find((part) => part.type === 'text')?.text ?? '';
			return { ok: !result.isError, error: text };
		}
	};
}

/** @typedef {ReturnType<typeof createMcpClient>} McpClient */
