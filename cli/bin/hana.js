#!/usr/bin/env node
/**
 * `hana`, Hana's command line: the process around `src/cli.js`, which hands it
 * this computer's terminal, network, clock, browser and editor.
 */
import { spawn, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline/promises';

import { run } from '../src/cli.js';
import { receiveLoopbackCode } from '../src/oauth.js';

const pkg = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));

/** Opens the address in this computer's browser; false when none could be started. @param {string} url */
function openBrowser(url) {
	const [command, args] =
		process.platform === 'darwin'
			? ['open', [url]]
			: process.platform === 'win32'
				? ['cmd', ['/c', 'start', '""', url]]
				: ['xdg-open', [url]];
	return new Promise((resolve) => {
		const child = spawn(command, args, { detached: true, stdio: 'ignore' });
		child.on('error', () => resolve(false));
		child.on('spawn', () => {
			child.unref();
			resolve(true);
		});
	});
}

/** Asks on the terminal, the question on stderr so stdout stays the answer's. @param {string} question */
async function prompt(question) {
	const reader = createInterface({ input: process.stdin, output: process.stderr });
	try {
		return await reader.question(question);
	} finally {
		reader.close();
	}
}

/** The text after the person changed it in their editor (`$VISUAL`, `$EDITOR`, else vi). @param {string} text */
async function edit(text) {
	const dir = await mkdtemp(join(tmpdir(), 'hana-'));
	const file = join(dir, 'draft.yaml');
	try {
		await writeFile(file, text, { mode: 0o600 });
		const editor = process.env.VISUAL || process.env.EDITOR || 'vi';
		spawnSync(`${editor} "${file}"`, { stdio: 'inherit', shell: true });
		return await readFile(file, 'utf8');
	} finally {
		await rm(dir, { recursive: true, force: true });
	}
}

process.exitCode = await run(process.argv.slice(2), {
	env: process.env,
	stdout: (text) => process.stdout.write(text),
	stderr: (text) => process.stderr.write(text),
	columns: Math.max(40, process.stdout.columns || 80),
	color: Boolean(process.stdout.isTTY) && !process.env.NO_COLOR,
	fetch: globalThis.fetch,
	now: Date.now,
	randomUUID,
	openBrowser,
	receiveCode: receiveLoopbackCode,
	prompt,
	edit,
	stdin: process.stdin,
	version: pkg.version
});
