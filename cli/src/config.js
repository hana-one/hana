/**
 * What `hana` keeps on this computer, in `$HANA_CONFIG_DIR`, else
 * `$XDG_CONFIG_HOME/hana`, else `~/.config/hana`:
 *
 * - `config.json`: the server it talks to last signed in to, and for each
 *   server the store `hana use` chose;
 * - `credentials.json` (readable by its owner alone, 0600): for each server the
 *   OAuth client it signed in as, the token endpoint, and the access and
 *   refresh tokens with when the access token ends.
 *
 * A server is named by its origin (`https://hana.one`), so a local stack and
 * production keep their own sign-ins side by side.
 */
import { chmod, mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';

export const DEFAULT_SERVER = 'https://hana.one';

/** Hana CLI as the platform registered it: a public client, PKCE, no secret. */
export const DEFAULT_CLIENT_ID = 'ef72ebac-36c6-43df-9f13-b135ef195a49';

/**
 * @typedef {{ server?: string; stores?: Record<string, string> }} CliConfig
 * @typedef {{
 *   clientId: string;
 *   tokenEndpoint: string;
 *   accessToken: string;
 *   refreshToken: string;
 *   expiresAt: number;
 * }} Credential
 * @typedef {Record<string, Credential>} Credentials
 */

/** @param {Record<string, string | undefined>} env */
export function configDir(env) {
	if (env.HANA_CONFIG_DIR) return env.HANA_CONFIG_DIR;
	const base = env.XDG_CONFIG_HOME || join(env.HOME || homedir(), '.config');
	return join(base, 'hana');
}

/** A server's origin, as its sign-in and store are kept by. @param {string} server */
export function serverOrigin(server) {
	const url = new URL(/^https?:\/\//i.test(server) ? server : `https://${server}`);
	return url.origin;
}

/**
 * @template T
 * @param {string} path
 * @param {T} empty
 * @returns {Promise<T>}
 */
async function readJson(path, empty) {
	try {
		return JSON.parse(await readFile(path, 'utf8'));
	} catch (error) {
		if (/** @type {NodeJS.ErrnoException} */ (error).code === 'ENOENT') return empty;
		throw error;
	}
}

/**
 * Writes beside the file and renames it into place, so a crash never leaves
 * half a file; a secret's file is its owner's alone from the first byte.
 *
 * @param {string} path
 * @param {unknown} value
 * @param {number} mode
 */
async function writeJson(path, value, mode) {
	const temporary = `${path}.${process.pid}.tmp`;
	await writeFile(temporary, `${JSON.stringify(value, null, 2)}\n`, { mode });
	await chmod(temporary, mode);
	await rename(temporary, path);
}

/** @param {string} dir */
export function createStore(dir) {
	const configPath = join(dir, 'config.json');
	const credentialsPath = join(dir, 'credentials.json');
	const ensure = () => mkdir(dir, { recursive: true, mode: 0o700 });
	return {
		dir,
		/** @returns {Promise<CliConfig>} */
		readConfig: () => readJson(configPath, /** @type {CliConfig} */ ({})),
		/** @param {CliConfig} config */
		async writeConfig(config) {
			await ensure();
			await writeJson(configPath, config, 0o644);
		},
		/** @returns {Promise<Credentials>} */
		readCredentials: () => readJson(credentialsPath, /** @type {Credentials} */ ({})),
		/** @param {Credentials} credentials */
		async writeCredentials(credentials) {
			await ensure();
			await writeJson(credentialsPath, credentials, 0o600);
		}
	};
}

/** @typedef {ReturnType<typeof createStore>} CliStore */
