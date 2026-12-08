/**
 * How `hana` signs in: OAuth 2.1 with PKCE against the authorization server
 * Hana's MCP server names (RFC 9728 protected resource metadata, then the
 * server's own RFC 8414 metadata), as Hana CLI, a public client with no
 * secret. The person accepts in a browser; the code comes back to a server
 * this computer listens with on 127.0.0.1 (as `gh` does), or, for a terminal
 * with no browser, to Hana's sign-in code page for the person to paste. Only
 * this process holds the PKCE verifier the code is exchanged with.
 */
import { createHash, randomBytes } from 'node:crypto';
import { createServer } from 'node:http';

export const LOOPBACK_PORT = 8976;
export const LOOPBACK_PATH = '/callback';
export const LOOPBACK_REDIRECT_URI = `http://127.0.0.1:${LOOPBACK_PORT}${LOOPBACK_PATH}`;
export const CODE_PAGE_PATH = '/app/start/oauth/code';
export const MCP_PATH = '/api/mcp';

/** What `hana` asks for: the person's address, to say whom it is signed in as. */
const SCOPE = 'email';

/** A refusal `hana` explains in its own words, by its code. */
export class CliError extends Error {
	/** @param {string} code @param {string} message @param {Record<string, string>} [values] */
	constructor(code, message, values = {}) {
		super(message);
		this.name = 'CliError';
		this.code = code;
		this.values = values;
	}
}

/**
 * @typedef {{
 *   issuer: string;
 *   authorizationEndpoint: string;
 *   tokenEndpoint: string;
 * }} AuthorizationServer
 * @typedef {{ accessToken: string; refreshToken: string; expiresAt: number }} Tokens
 * @typedef {(input: string | URL, init?: RequestInit) => Promise<Response>} Fetch
 */

/** @param {Fetch} fetcher @param {string} url @returns {Promise<Record<string, unknown> | null>} */
async function getJson(fetcher, url) {
	let response;
	try {
		response = await fetcher(url, { headers: { accept: 'application/json' } });
	} catch {
		return null;
	}
	if (!response.ok) return null;
	try {
		const body = await response.json();
		return typeof body === 'object' && body !== null ? body : null;
	} catch {
		return null;
	}
}

/**
 * The authorization server of Hana at `origin`: the issuer its MCP server's
 * protected resource metadata names, and that issuer's endpoints from its own
 * metadata (RFC 8414's address first, then the issuer-relative one Supabase
 * Auth also serves), else the paths Supabase Auth gives them.
 *
 * @param {string} origin
 * @param {Fetch} fetcher
 * @returns {Promise<AuthorizationServer>}
 */
export async function discoverAuthorizationServer(origin, fetcher) {
	const resource =
		(await getJson(fetcher, `${origin}/.well-known/oauth-protected-resource${MCP_PATH}`)) ??
		(await getJson(fetcher, `${origin}/.well-known/oauth-protected-resource`));
	const servers = resource?.authorization_servers;
	const issuer = Array.isArray(servers) && typeof servers[0] === 'string' ? servers[0] : null;
	if (!issuer) throw new CliError('discovery_failed', `No authorization server at ${origin}`);
	const issuerUrl = new URL(issuer);
	const path = issuerUrl.pathname.replace(/\/+$/, '');
	const metadata =
		(await getJson(fetcher, `${issuerUrl.origin}/.well-known/oauth-authorization-server${path}`)) ??
		(await getJson(
			fetcher,
			`${issuer.replace(/\/+$/, '')}/.well-known/oauth-authorization-server`
		));
	const authorization = metadata?.authorization_endpoint;
	const token = metadata?.token_endpoint;
	return {
		issuer,
		authorizationEndpoint:
			typeof authorization === 'string'
				? authorization
				: `${issuer.replace(/\/+$/, '')}/oauth/authorize`,
		tokenEndpoint: typeof token === 'string' ? token : `${issuer.replace(/\/+$/, '')}/oauth/token`
	};
}

/** A PKCE verifier and its S256 challenge. */
export function pkcePair() {
	// @allow-random-draw: a sign-in's secret; a journey records no picture of `hana login`, and a fixed one would be no secret
	const verifier = randomBytes(32).toString('base64url');
	return { verifier, challenge: createHash('sha256').update(verifier).digest('base64url') };
}

/** A state no other sign-in shares. */
export function newState() {
	// @allow-random-draw: a sign-in's state; a journey records no picture of `hana login`, and a fixed one would guard nothing
	return randomBytes(16).toString('base64url');
}

/**
 * @param {{
 *   authorizationEndpoint: string;
 *   clientId: string;
 *   redirectUri: string;
 *   challenge: string;
 *   state: string;
 * }} request
 */
export function authorizeUrl(request) {
	const url = new URL(request.authorizationEndpoint);
	url.search = new URLSearchParams({
		response_type: 'code',
		client_id: request.clientId,
		redirect_uri: request.redirectUri,
		code_challenge: request.challenge,
		code_challenge_method: 'S256',
		state: request.state,
		scope: SCOPE
	}).toString();
	return url.toString();
}

/**
 * The token endpoint's answer to a form, as tokens.
 *
 * @param {string} tokenEndpoint
 * @param {Record<string, string>} form
 * @param {Fetch} fetcher
 * @param {() => number} now
 * @returns {Promise<Tokens>}
 */
async function tokenRequest(tokenEndpoint, form, fetcher, now) {
	const response = await fetcher(tokenEndpoint, {
		method: 'POST',
		headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' },
		body: new URLSearchParams(form).toString()
	});
	/** @type {Record<string, unknown>} */
	let body = {};
	try {
		body = await response.json();
	} catch {
		// An answer that is no JSON is refused below.
	}
	if (!response.ok || typeof body.access_token !== 'string') {
		const reason =
			typeof body.error_description === 'string'
				? body.error_description
				: typeof body.error === 'string'
					? body.error
					: `HTTP ${response.status}`;
		if (form.grant_type !== 'refresh_token') throw new CliError('token_refused', reason);
		// Only the server refusing the grant ends the sign-in (RFC 6749 §5.2 answers it 400,
		// a client it does not know 401). A busy or failing server (429, a 5xx) or an answer
		// with no token is a passing fault: the credential stays, and the next call asks again.
		throw new CliError(
			response.status === 400 || response.status === 401 ? 'session_ended' : 'unreachable',
			reason
		);
	}
	const expiresIn = typeof body.expires_in === 'number' ? body.expires_in : 3600;
	return {
		accessToken: body.access_token,
		refreshToken:
			typeof body.refresh_token === 'string' ? body.refresh_token : (form.refresh_token ?? ''),
		expiresAt: now() + expiresIn * 1000
	};
}

/**
 * @param {{
 *   tokenEndpoint: string;
 *   clientId: string;
 *   code: string;
 *   redirectUri: string;
 *   verifier: string;
 *   fetch: Fetch;
 *   now: () => number;
 * }} exchange
 */
export function exchangeCode(exchange) {
	return tokenRequest(
		exchange.tokenEndpoint,
		{
			grant_type: 'authorization_code',
			code: exchange.code,
			redirect_uri: exchange.redirectUri,
			client_id: exchange.clientId,
			code_verifier: exchange.verifier
		},
		exchange.fetch,
		exchange.now
	);
}

/**
 * Supabase Auth hands out a new refresh token with every refresh: the caller
 * keeps the one this answers.
 *
 * @param {{ tokenEndpoint: string; clientId: string; refreshToken: string; fetch: Fetch; now: () => number }} refresh
 */
export function refreshTokens(refresh) {
	return tokenRequest(
		refresh.tokenEndpoint,
		{
			grant_type: 'refresh_token',
			refresh_token: refresh.refreshToken,
			client_id: refresh.clientId
		},
		refresh.fetch,
		refresh.now
	);
}

/** An access token's claims, read without checking it (its server checks it). @param {string} token */
export function tokenClaims(token) {
	try {
		const payload = token.split('.')[1] ?? '';
		return /** @type {Record<string, unknown>} */ (
			JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'))
		);
	} catch {
		return {};
	}
}

/**
 * What a person pasted: the code alone, or the whole address the code page
 * was at.
 *
 * @param {string} pasted
 */
export function pastedCode(pasted) {
	const text = pasted.trim();
	if (/^https?:\/\//i.test(text)) {
		try {
			return new URL(text).searchParams.get('code') ?? '';
		} catch {
			return '';
		}
	}
	return text;
}

/**
 * Listens on 127.0.0.1 for the browser's return and answers with the code,
 * once: a return for another sign-in (another state) or a declined one is
 * refused, and the page the browser shows says what happened in the person's
 * language.
 *
 * @param {{
 *   state: string;
 *   page: (kind: 'signed_in' | 'declined') => string;
 *   timeoutMs?: number;
 *   port?: number;
 *   onListening?: (port: number) => void;
 * }} options
 * @returns {Promise<string>}
 */
export function receiveLoopbackCode(options) {
	return new Promise((resolve, reject) => {
		const server = createServer((request, response) => {
			const url = new URL(request.url ?? '/', LOOPBACK_REDIRECT_URI);
			if (url.pathname !== LOOPBACK_PATH) {
				response.writeHead(404).end();
				return;
			}
			const finish = (
				/** @type {'signed_in' | 'declined'} */ kind,
				/** @type {() => void} */ settle
			) => {
				response.writeHead(200, {
					'content-type': 'text/html; charset=utf-8',
					'cache-control': 'no-store',
					'referrer-policy': 'no-referrer'
				});
				response.end(options.page(kind));
				clearTimeout(timer);
				server.close();
				settle();
			};
			if (url.searchParams.get('state') !== options.state) {
				finish('declined', () => reject(new CliError('login_other_request', 'another sign-in')));
				return;
			}
			const code = url.searchParams.get('code');
			if (!code) {
				finish('declined', () => reject(new CliError('login_declined', 'declined')));
				return;
			}
			finish('signed_in', () => resolve(code));
		});
		const timer = setTimeout(
			() => {
				server.close();
				reject(new CliError('login_no_code', 'no code in time'));
			},
			options.timeoutMs ?? 5 * 60_000
		);
		server.on('error', (error) => {
			clearTimeout(timer);
			reject(error);
		});
		server.listen(options.port ?? LOOPBACK_PORT, '127.0.0.1', () => {
			const address = server.address();
			if (address && typeof address === 'object') options.onListening?.(address.port);
		});
	});
}
