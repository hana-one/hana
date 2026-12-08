/**
 * `hana`, Hana's command line (action-draft plan phase 8, WO-8g): a thin
 * client of Hana's MCP server with a terminal's way of showing what it
 * answers. Every command is one call of the contract the web pages, the
 * assistant and any MCP client use: the declared actions as tools, a write
 * saved as the person's draft until it is submitted, and the program's own
 * tools for stores and drafts (`src/lib/actions/program-tools.ts`). It holds
 * no rule of its own: what may be done is the server's to say.
 *
 * Everything outside the process comes in through `CliIo` (the network, the
 * clock, the browser, the editor, the terminal), so a test drives every
 * command against a stack or a stand-in.
 */
import { readFile } from 'node:fs/promises';

import { parse as parseYaml, stringify as stringifyYaml } from 'yaml';

import { flagText, parseArgs, setField } from './args.js';
import {
	configDir,
	createStore,
	DEFAULT_CLIENT_ID,
	DEFAULT_SERVER,
	serverOrigin
} from './config.js';
import { createMcpClient, createSession } from './mcp-client.js';
import {
	authorizeUrl,
	CliError,
	CODE_PAGE_PATH,
	discoverAuthorizationServer,
	exchangeCode,
	LOOPBACK_REDIRECT_URI,
	newState,
	pastedCode,
	pkcePair,
	tokenClaims
} from './oauth.js';
import { ANSI_STYLE, missingCount, PLAIN, renderCard, renderTable } from './render.js';
import { runStdioServer } from './stdio.js';
import { cliLocale, sayer, usageText } from './words.js';
import { inputTemplate, inputToYaml, yamlToInput } from './yaml-input.js';

/**
 * @typedef {import('./oauth.js').Fetch} Fetch
 * @typedef {import('./render.js').CardWords} CardWords
 * @typedef {import('./mcp-client.js').McpClient} McpClient
 * @typedef {import('./words.js').WordKey} WordKey
 * @typedef {{
 *   env: Record<string, string | undefined>;
 *   stdout(text: string): void;
 *   stderr(text: string): void;
 *   columns: number;
 *   color: boolean;
 *   fetch: Fetch;
 *   now(): number;
 *   randomUUID(): string;
 *   openBrowser(url: string): Promise<boolean>;
 *   receiveCode(options: { state: string; page: (kind: 'signed_in' | 'declined') => string }): Promise<string>;
 *   prompt(question: string): Promise<string>;
 *   edit(text: string): Promise<string>;
 *   stdin: NodeJS.ReadableStream;
 *   version: string;
 * }} CliIo
 */

/** The program's own tools: `hana actions` lists the declared actions only. */
const PROGRAM_TOOLS = new Set([
	'store_list',
	'draft_list',
	'draft_read',
	'draft_preview',
	'draft_submit',
	'draft_discard'
]);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** What a refusal says, by its code, in the person's words. */
const CODE_WORDS = /** @type {Record<string, WordKey>} */ ({
	not_signed_in: 'notSignedIn',
	session_ended: 'sessionEnded',
	unreachable: 'unreachable',
	discovery_failed: 'unreachable',
	login_declined: 'loginDeclined',
	login_other_request: 'loginOtherRequest',
	login_no_code: 'loginNoCode',
	no_store: 'noStore',
	unknown_store: 'unknownStore',
	unknown_action: 'unknownAction',
	no_such_draft: 'noSuchDraft',
	several_drafts: 'severalDrafts'
});

/**
 * @param {unknown} value
 * @returns {value is Record<string, unknown>}
 */
const isRecord = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * What a draft's preview says it does to customers (`PreviewImpact`): a line
 * for each count that is not nothing, money said in its currency in the
 * person's language. People told is said apart: telling the store's people
 * is no change to a customer.
 *
 * @param {unknown} impact
 * @param {ReturnType<typeof sayer>} say
 * @param {string} locale
 * @returns {{ customers: string[]; told: string | null }}
 */
export function impactLines(impact, say, locale) {
	const counts = /** @type {Record<string, unknown>} */ (isRecord(impact) ? impact : {});
	const count = (/** @type {string} */ key) => (typeof counts[key] === 'number' ? counts[key] : 0);
	/** @param {string} key @returns {Array<{ amount: number; currency_code: string }>} */
	const sums = (key) => {
		const listed = counts[key];
		if (!Array.isArray(listed)) return [];
		return listed.flatMap((/** @type {unknown} */ row) =>
			isRecord(row) && typeof row.amount === 'number' && row.amount !== 0
				? [{ amount: row.amount, currency_code: String(row.currency_code ?? '') }]
				: []
		);
	};
	const amounts = (/** @type {string} */ key) =>
		sums(key)
			.map((row) => {
				try {
					return new Intl.NumberFormat(locale, {
						style: 'currency',
						currency: row.currency_code
					}).format(row.amount);
				} catch {
					return `${row.amount} ${row.currency_code}`;
				}
			})
			.join(', ');
	/** @type {string[]} */
	const customers = [];
	if (count('registrations'))
		customers.push(say('impactRegistrations', { count: count('registrations') }));
	if (count('customers')) customers.push(say('impactCustomers', { count: count('customers') }));
	if (amounts('money')) customers.push(say('impactMoney', { amounts: amounts('money') }));
	if (amounts('balance_money'))
		customers.push(say('impactBalanceMoney', { amounts: amounts('balance_money') }));
	if (count('units')) customers.push(say('impactUnits', { count: count('units') }));
	return {
		customers,
		told: count('notices') ? say('impactNotices', { count: count('notices') }) : null
	};
}

/** A draft's state in the person's words. @param {string} state @param {ReturnType<typeof sayer>} say */
function stateWords(state, say) {
	/** @type {Record<string, WordKey>} */
	const words = {
		waiting: 'stateWaiting',
		done: 'stateDone',
		failed: 'stateFailed',
		removed: 'stateRemoved',
		discarded: 'stateDiscarded'
	};
	return words[state] ? say(words[state]) : state;
}

/**
 * Who decides an intent of a draft, from its gate: in force at once, waiting
 * for its reviewers, or not the person's to file.
 *
 * @param {{ gate: string; reviewers?: number | null }} row
 * @param {ReturnType<typeof sayer>} say
 */
function gateWords(row, say) {
	if (row.gate === 'open') return say('gateOpen');
	if (row.gate === 'review') return say('gateReview', { count: row.reviewers || 1 });
	if (row.gate === 'closed') return say('gateClosed');
	return row.gate;
}

/** The first sentence of a tool's description. @param {string} text */
function firstSentence(text) {
	const end = text.search(/[.。](\s|$)/);
	return end === -1 ? text : text.slice(0, end + 1);
}

/**
 * Runs one command line; answers the exit code.
 *
 * @param {readonly string[]} argv
 * @param {CliIo} io
 * @returns {Promise<number>}
 */
export async function run(argv, io) {
	const args = parseArgs(argv);
	const locale = cliLocale(io.env);
	const say = sayer(locale);
	const style = io.color ? ANSI_STYLE : PLAIN;
	const store = createStore(configDir(io.env));
	const out = (/** @type {string} */ line = '') => io.stdout(`${line}\n`);
	const err = (/** @type {string} */ line) => io.stderr(`${line}\n`);
	const [command, sub, target] = args.words;

	if (args.flags.version) {
		out(io.version);
		return 0;
	}
	if (!command || command === 'help' || args.flags.help) {
		out(usageText(locale, io.columns));
		return 0;
	}

	const config = await store.readConfig();
	const origin = serverOrigin(
		flagText(args, 'server') ?? io.env.HANA_SERVER ?? config.server ?? DEFAULT_SERVER
	);

	/** The person's MCP client at this server. */
	async function mcp() {
		const client = await mcpOrVisitor();
		if (!client.signedIn) throw new CliError('not_signed_in', 'not signed in');
		return client;
	}

	/** The person's MCP client at this server, or a visitor's where nobody is signed in. */
	async function mcpOrVisitor() {
		const credential = (await store.readCredentials())[origin];
		if (!credential) return createMcpClient({ origin, fetch: io.fetch, session: null, locale });
		const session = createSession({
			credential,
			fetch: io.fetch,
			now: io.now,
			async save(next) {
				const all = await store.readCredentials();
				all[origin] = next;
				await store.writeCredentials(all);
			}
		});
		return createMcpClient({ origin, fetch: io.fetch, session, locale });
	}

	/** The store a command acts at. */
	function storeHandle() {
		const handle = flagText(args, 'store') ?? config.stores?.[origin];
		if (!handle) throw new CliError('no_store', 'no store');
		return handle;
	}

	/**
	 * The store a call of the tool names: the one the command acts at, for a tool
	 * whose input takes one (a person's own, such as `profile_save`, takes none,
	 * and needs no store chosen). A tool the server does not list is sent it, and
	 * answered by the server.
	 *
	 * @param {{ inputSchema?: { properties?: Record<string, unknown> } } | undefined} tool
	 */
	function storeFor(tool) {
		return tool && !('store' in (tool.inputSchema?.properties ?? {}))
			? {}
			: { store: storeHandle() };
	}

	/** @param {CardWords | null | undefined} card */
	function printCard(card) {
		if (!card) return;
		for (const line of renderCard(card, {
			columns: io.columns,
			style,
			words: {
				was: (value) => say('rowWas', { value }),
				missing: (why) => say('rowMissing', { why })
			}
		}))
			out(line);
	}

	/**
	 * What a write answered: its card and what became of it.
	 *
	 * @param {Record<string, unknown>} answer
	 */
	function printWrite(answer) {
		if (answer.ok === false) {
			err(say('inputRefused', { message: String(answer.error ?? '') }));
			return 1;
		}
		const card = /** @type {CardWords | null} */ (answer.card ?? null);
		printCard(card);
		if (card) out();
		const id = String(answer.draftId ?? '');
		switch (answer.status) {
			case 'drafted': {
				out(say('draftSaved', { id }));
				const missing = card ? missingCount(card) : 0;
				out(missing > 0 ? say('missingCount', { count: missing }) : say('nothingMissing', { id }));
				return 0;
			}
			case 'done':
				out(say('statusDone'));
				// A write done at once (an agenda, a room's hours) says what it made,
				// which the next command names.
				if (typeof answer.id === 'string') out(say('madeId', { id: answer.id }));
				return 0;
			case 'waiting':
				out(say('statusWaiting'));
				return 0;
			default:
				out(answer.requestStatus ? say('statusFiled') : say('alreadyFiled'));
				return 0;
		}
	}

	/**
	 * A draft named by its id or the start of it, among the person's at the store.
	 *
	 * @param {McpClient} client
	 * @param {string | undefined} named
	 */
	async function draftId(client, named) {
		if (!named) throw new CliError('no_such_draft', 'no draft named', { id: '' });
		if (UUID.test(named)) return named;
		const listed = await client.callTool('draft_list', { store: storeHandle() });
		const drafts = /** @type {Array<{ draftId: string }>} */ (listed.drafts ?? []);
		const matches = drafts.filter((draft) => draft.draftId.startsWith(named.toLowerCase()));
		if (matches.length === 0) throw new CliError('no_such_draft', 'no draft', { id: named });
		if (matches.length > 1) throw new CliError('several_drafts', 'several drafts', { id: named });
		return matches[0].draftId;
	}

	/**
	 * @param {Record<string, unknown>} answer
	 * @returns {asserts answer is Record<string, unknown> & { ok: true }}
	 */
	function mustBeOk(answer) {
		if (answer.ok === false) throw new CliError('refused', String(answer.error ?? 'refused'));
	}

	/** @param {(client: McpClient) => Promise<number>} body */
	async function withMcp(body) {
		return body(await mcp());
	}

	/**
	 * A sign-in begun at Hana's authorization server: the address the person
	 * opens, and `finish`, which exchanges the code it gave back for the tokens
	 * and keeps them. The code comes back to this computer's loopback address,
	 * or, `paste`, is shown on Hana's code page for the person to paste.
	 *
	 * @param {{ paste: boolean }} how
	 */
	async function beginSignIn(how) {
		const clientId = flagText(args, 'client-id') ?? io.env.HANA_CLIENT_ID ?? DEFAULT_CLIENT_ID;
		const server = await discoverAuthorizationServer(origin, io.fetch);
		const { verifier, challenge } = pkcePair();
		const state = newState();
		const redirectUri = how.paste ? `${origin}${CODE_PAGE_PATH}` : LOOPBACK_REDIRECT_URI;
		const url = authorizeUrl({
			authorizationEndpoint: server.authorizationEndpoint,
			clientId,
			redirectUri,
			challenge,
			state
		});
		return {
			url,
			state,
			/** The person signed in by `code`: their tokens kept, who they are answered. @param {string} code */
			async finish(code) {
				const tokens = await exchangeCode({
					tokenEndpoint: server.tokenEndpoint,
					clientId,
					code,
					redirectUri,
					verifier,
					fetch: io.fetch,
					now: io.now
				});
				const credentials = await store.readCredentials();
				credentials[origin] = { clientId, tokenEndpoint: server.tokenEndpoint, ...tokens };
				await store.writeCredentials(credentials);
				await store.writeConfig({ ...(await store.readConfig()), server: origin });
				const claims = tokenClaims(tokens.accessToken);
				return String(claims.email ?? claims.sub ?? '');
			}
		};
	}

	/** Listens on the loopback address for the code a sign-in's browser gives back. @param {string} state */
	function receiveLoopbackCode(state) {
		return io.receiveCode({ state, page: (kind) => callbackPage(kind, say, locale) });
	}

	const commands = /** @type {Record<string, () => Promise<number>>} */ ({
		async login() {
			const paste = args.flags.paste === true;
			const signIn = await beginSignIn({ paste });
			let code;
			if (paste) {
				out(say('visitToSignIn'));
				out(signIn.url);
				code = pastedCode(await io.prompt(say('pastePrompt')));
				if (!code) throw new CliError('login_no_code', 'no code');
			} else {
				const receiving = receiveLoopbackCode(signIn.state);
				out(say('openingBrowser'));
				out(signIn.url);
				await io.openBrowser(signIn.url);
				err(say('waitingForBrowser'));
				code = await receiving;
			}
			const who = await signIn.finish(code);
			out(say('signedInAs', { server: origin, who }));
			return 0;
		},

		async logout() {
			const credentials = await store.readCredentials();
			delete credentials[origin];
			await store.writeCredentials(credentials);
			out(say('signedOut', { server: origin }));
			return 0;
		},

		async status() {
			const credential = (await store.readCredentials())[origin];
			if (!credential) {
				out(say('notSignedInAnywhere', { server: origin }));
				return 1;
			}
			const claims = tokenClaims(credential.accessToken);
			out(say('signedInAs', { server: origin, who: String(claims.email ?? claims.sub ?? '') }));
			const handle = flagText(args, 'store') ?? config.stores?.[origin];
			out(handle ? say('usingStore', { store: handle }) : say('noStoreYet'));
			return 0;
		},

		stores: () =>
			withMcp(async (client) => {
				const listed = await client.callTool('store_list', {});
				mustBeOk(listed);
				const stores = /** @type {Array<{ store: string; name: string; owner: boolean }>} */ (
					listed.stores ?? []
				);
				if (stores.length === 0) {
					out(say('noStores'));
					return 0;
				}
				for (const line of renderTable(
					[say('columnStore'), say('columnName'), say('columnYours')],
					stores.map((row) => [row.store, row.name, row.owner ? say('owner') : '']),
					{ columns: io.columns, style }
				))
					out(line);
				return 0;
			}),

		use: () =>
			withMcp(async (client) => {
				const named = sub ?? '';
				const listed = await client.callTool('store_list', {});
				mustBeOk(listed);
				const stores = /** @type {Array<{ store: string }>} */ (listed.stores ?? []);
				const found = stores.find((row) => row.store.toLowerCase() === named.toLowerCase());
				if (!found) throw new CliError('unknown_store', 'unknown store', { store: named });
				await store.writeConfig({
					...config,
					server: origin,
					stores: { ...config.stores, [origin]: found.store }
				});
				out(say('storeSet', { store: found.store }));
				return 0;
			}),

		actions: () =>
			withMcp(async (client) => {
				const tools = (await client.listTools()).filter((tool) => !PROGRAM_TOOLS.has(tool.name));
				for (const line of renderTable(
					[say('columnAction'), say('columnKind'), say('columnDoes')],
					tools.map((tool) => [
						tool.name,
						tool.annotations?.readOnlyHint ? say('kindRead') : say('kindWrite'),
						firstSentence(tool.description)
					]),
					{ columns: io.columns, style }
				))
					out(line);
				return 0;
			}),

		read: () =>
			withMcp(async (client) => {
				const tool = (await client.listTools()).find((candidate) => candidate.name === sub);
				const answer = await client.callTool(sub ?? '', { ...args.fields, ...storeFor(tool) });
				mustBeOk(answer);
				out(stringifyYaml(answer.value).trimEnd());
				return 0;
			}),

		draft: () =>
			withMcp(async (client) => {
				switch (sub) {
					case 'new':
						return draftNew(client);
					case 'list':
						return draftList(client);
					case 'show':
						return draftShow(client);
					case 'edit':
						return draftEdit(client);
					case 'preview':
						return draftPreview(client, await draftId(client, target)).then((answer) =>
							answer.ok === false && answer.code !== 'no_preview' ? 1 : 0
						);
					case 'submit':
						return draftSubmit(client);
					case 'discard': {
						const id = await draftId(client, target);
						const answer = await client.callTool('draft_discard', {
							store: storeHandle(),
							draftId: id
						});
						mustBeOk(answer);
						out(say('discarded', { id }));
						return 0;
					}
					default:
						err(say('unknownCommand', { command: `draft ${sub ?? ''}`.trim() }));
						return 1;
				}
			}),

		async mcp() {
			// Signed out is a visitor's until the program calls sign_in (`runStdioServer`).
			let client = await mcpOrVisitor();
			/** @type {{ url: string; opened: boolean; done: Promise<void> } | null} */
			let pending = null;
			/** @type {import('./stdio.js').Account} */
			const account = {
				signedIn: () => client.signedIn,
				async signIn() {
					// One sign-in at a time: a second call answers the one the browser has open.
					if (pending) return pending;
					const signIn = await beginSignIn({ paste: false });
					const receiving = receiveLoopbackCode(signIn.state);
					const opened = await io.openBrowser(signIn.url);
					err(say('openingBrowser'));
					err(signIn.url);
					const started = {
						url: signIn.url,
						opened,
						done: receiving
							.then((code) => signIn.finish(code))
							.then(async (who) => {
								client = await mcpOrVisitor();
								err(say('signedInAs', { server: origin, who }));
							})
							.catch((/** @type {unknown} */ error) => {
								err(errorWords(error));
								throw error;
							})
							.finally(() => {
								pending = null;
							})
					};
					pending = started;
					return started;
				},
				async signOut() {
					const credentials = await store.readCredentials();
					delete credentials[origin];
					await store.writeCredentials(credentials);
					client = await mcpOrVisitor();
					err(say('sessionEnded', { server: origin }));
				}
			};
			err(say('mcpReady', { server: origin }));
			await runStdioServer({
				input: io.stdin,
				write: (line) => out(line),
				client: { post: (message) => client.post(message) },
				account
			});
			return 0;
		}
	});

	/** @param {McpClient} client */
	async function draftNew(client) {
		const action = target ?? '';
		const tool = (await client.listTools()).find(
			(candidate) => candidate.name === action && !PROGRAM_TOOLS.has(candidate.name)
		);
		if (!tool || tool.annotations?.readOnlyHint) {
			throw new CliError('unknown_action', 'unknown action', { action });
		}
		/** @type {Record<string, unknown>} */
		let fields = {};
		const file = flagText(args, 'input');
		if (file) {
			const text = file === '-' ? await readAll(io.stdin) : await readFile(file, 'utf8');
			fields = yamlToInput(text) ?? {};
		}
		for (const [name, value] of Object.entries(args.fields)) setField(fields, name, value);
		if (args.flags.edit === true || Object.keys(fields).length === 0) {
			const header = say('newHeader', { action });
			const edited = yamlToInput(
				await io.edit(
					Object.keys(fields).length > 0
						? inputToYaml(header, fields)
						: inputTemplate(header, tool.inputSchema)
				)
			);
			if (!edited) {
				out(say('leftAsItWas'));
				return 0;
			}
			fields = edited;
		}
		// The call's key, by the field its tool names: a draft's id, or for a write done at
		// once the key a retry of it is answered by (the server requires the one it offers).
		// A key the person gave (--id, or the field in the input they wrote) is kept, so the
		// same input sent again is answered by what it did the first time.
		const offered = tool.inputSchema.properties ?? {};
		const keyField = 'draftId' in offered ? 'draftId' : 'replayKey' in offered ? 'replayKey' : null;
		const given = keyField && typeof fields[keyField] === 'string' ? fields[keyField] : null;
		// @allow-random-draw: the caller's draw: bin/hana.js hands node's, a terminal journey drawUuid('cli')
		const key = flagText(args, 'id') ?? given ?? io.randomUUID();
		const answer = await client.callTool(action, {
			...fields,
			...storeFor(tool),
			...(keyField ? { [keyField]: key } : {}),
			...(args.flags.submit === true ? { submit: true } : {})
		});
		return printWrite(answer);
	}

	/** @param {McpClient} client */
	async function draftList(client) {
		const listed = await client.callTool('draft_list', { store: storeHandle() });
		mustBeOk(listed);
		const drafts =
			/** @type {Array<{ draftId: string; action: string; state: string; card?: CardWords | null }>} */ (
				listed.drafts ?? []
			);
		if (drafts.length === 0) {
			out(say('draftsNone'));
			return 0;
		}
		for (const line of renderTable(
			[say('columnDraft'), say('columnAction'), say('columnState'), say('columnTitle')],
			drafts.map((draft) => [
				draft.draftId.slice(0, 8),
				draft.action,
				stateWords(draft.state, say),
				draft.card?.title ?? ''
			]),
			{ columns: io.columns, style }
		))
			out(line);
		return 0;
	}

	/** @param {McpClient} client @param {string} id */
	async function readDraft(client, id) {
		const answer = await client.callTool('draft_read', { store: storeHandle(), draftId: id });
		mustBeOk(answer);
		return /** @type {{ draftId: string; action: string; input: unknown; state: string; refusal: { message?: string } | null; request: { status?: string } | null }} */ (
			/** @type {unknown} */ (answer)
		);
	}

	/** @param {McpClient} client */
	async function draftShow(client) {
		const draft = await readDraft(client, await draftId(client, target));
		out(style.bold(`${draft.action} · ${draft.draftId}`));
		out(say('draftState', { state: stateWords(draft.state, say) }));
		if (draft.request?.status) out(say('draftRequest', { status: draft.request.status }));
		if (draft.refusal?.message) out(say('draftRefusal', { message: draft.refusal.message }));
		out(say('draftInput'));
		out(
			stringifyYaml(draft.input)
				.trimEnd()
				.split('\n')
				.map((line) => `  ${line}`)
				.join('\n')
		);
		return 0;
	}

	/** @param {McpClient} client */
	async function draftEdit(client) {
		const draft = await readDraft(client, await draftId(client, target));
		if (draft.state === 'done') {
			out(say('alreadyFiled'));
			return 0;
		}
		const before = inputToYaml(
			say('editHeader', { id: draft.draftId, action: draft.action }),
			draft.input
		);
		const after = await io.edit(before);
		const edited = after.trim() === '' || after === before ? null : yamlToInput(after);
		if (!edited || JSON.stringify(edited) === JSON.stringify(parseYaml(before))) {
			out(say('leftAsItWas'));
			return 0;
		}
		return printWrite(
			await client.callTool(draft.action, {
				...edited,
				store: storeHandle(),
				draftId: draft.draftId
			})
		);
	}

	/**
	 * What submitting a draft would do: who decides it and what reaches a
	 * customer. Answers the server's preview.
	 *
	 * @param {McpClient} client
	 * @param {string} id
	 */
	async function draftPreview(client, id) {
		const answer = await client.callTool('draft_preview', { store: storeHandle(), draftId: id });
		if (answer.ok === false) {
			if (answer.code === 'no_preview') out(say('previewNone'));
			else err(say('refused', { message: String(answer.error ?? '') }));
			return answer;
		}
		const decides =
			/** @type {Array<{ intent: string; gate: string; reviewers?: number | null }>} */ (
				answer.decides ?? []
			);
		if (decides.length > 0) out(style.bold(say('previewDecides')));
		for (const row of decides) out(`  ${row.intent}: ${gateWords(row, say)}`);
		out(style.bold(say('previewImpact')));
		const impact = impactLines(answer.impact, say, locale);
		if (impact.customers.length === 0) out(`  ${say('previewNothing')}`);
		for (const line of impact.customers) out(`  ${line}`);
		if (impact.told) out(`  ${impact.told}`);
		return answer;
	}

	/** @param {McpClient} client */
	async function draftSubmit(client) {
		const id = await draftId(client, target);
		/** @type {string | undefined} */
		let fence;
		if (args.flags['no-preview'] !== true) {
			const preview = await draftPreview(client, id);
			if (preview.ok === false && preview.code !== 'no_preview') return 1;
			if (typeof preview.fence === 'string') fence = preview.fence;
			out();
		}
		return printWrite(
			await client.callTool('draft_submit', {
				store: storeHandle(),
				draftId: id,
				...(fence ? { expectedFence: fence } : {})
			})
		);
	}

	try {
		const handler = commands[command];
		if (!handler) {
			err(say('unknownCommand', { command }));
			return 1;
		}
		return await handler();
	} catch (error) {
		if (error instanceof CliError || error instanceof SyntaxError) {
			err(errorWords(error));
			return 1;
		}
		throw error;
	}

	/** What `hana` says of a failure, in the person's language. @param {unknown} error */
	function errorWords(error) {
		if (error instanceof CliError) {
			const key = CODE_WORDS[error.code];
			return key
				? say(key, { server: origin, message: error.message, ...error.values })
				: say('refused', { message: error.message });
		}
		if (error instanceof SyntaxError) return say('inputRefused', { message: error.message });
		return error instanceof Error ? error.message : String(error);
	}
}

/** @param {NodeJS.ReadableStream} stream */
async function readAll(stream) {
	/** @type {Buffer[]} */
	const chunks = [];
	for await (const chunk of stream) chunks.push(Buffer.from(chunk));
	return Buffer.concat(chunks).toString('utf8');
}

/**
 * The page the browser shows once it brought the code back to this computer.
 *
 * @param {'signed_in' | 'declined'} kind
 * @param {ReturnType<typeof sayer>} say
 * @param {string} locale
 */
export function callbackPage(kind, say, locale) {
	const title = kind === 'signed_in' ? say('callbackTitle') : say('loginDeclined');
	const body = kind === 'signed_in' ? say('callbackBody') : say('callbackDeclined');
	const escape = (/** @type {string} */ text) =>
		text.replace(/[&<>"]/g, (character) => `&#${character.charCodeAt(0)};`);
	return `<!doctype html><html lang="${locale}"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${escape(title)}</title><body style="font:16px system-ui,sans-serif;max-width:32rem;margin:4rem auto;padding:0 1rem"><h1 style="font-size:1.25rem">${escape(title)}</h1><p>${escape(body)}</p></body></html>`;
}
