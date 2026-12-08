# hana

Hana from a terminal, and Hana's MCP server for a program on your computer.
`hana` is a thin client of Hana's MCP server (`https://hana.one/api/mcp`): every
command is a call of the same contract Hana's pages and a store's assistant
use. A store's write is saved as your draft until you submit it, and what you
may do is Hana's to say. Node 20 or later.

```sh
npx -y @hana-one/cli help
npm install -g @hana-one/cli   # then: hana help
```

## Sign in and work at a store

```sh
hana login                     # accept in your browser; the code comes back to 127.0.0.1:8976
hana login --paste             # a terminal with no browser: paste the code the page shows
hana stores
hana use eds
hana actions
hana draft new class_cancel eventId=0b6c…            # fields as name=value, title.en=… writes inside an object
hana draft new knowledge_article_save --edit         # fill the input in your editor (YAML)
hana draft list
hana draft edit 7c0f                                 # a draft by its id or the start of it
hana draft submit 7c0f                               # previews, then submits what was previewed
```

`--store <store>` names the store for one command, `--submit` files a new draft
at once.

## For a program on this computer

`hana mcp` serves Hana's MCP server on stdio, for a program that speaks MCP over
stdio (Claude Code, Codex, an editor):

```sh
claude mcp add hana -- npx -y @hana-one/cli mcp
codex mcp add hana -- npx -y @hana-one/cli mcp
```

It starts whether or not you are signed in. Signed out, it answers what every
store shows anyone (classes, prices, appointments, opening hours) and offers one
tool of its own, `sign_in`, which opens your browser at Hana's sign-in; once you
accept, your own tools are there (your stores, orders, passes and classes, and
a store's work if you run one) and the program is told its tools changed. A
sign-in that ends puts it back to what anyone may read, the same way.

Claude Code, Codex and Antigravity can also reach `https://hana.one/api/mcp`
directly, signing in themselves: Hana's plugin for each is at
[github.com/hana-one/hana](https://github.com/hana-one/hana).

## What it keeps, and where

In `$HANA_CONFIG_DIR`, else `$XDG_CONFIG_HOME/hana`, else `~/.config/hana`:
`config.json` (the server and the store you use) and `credentials.json` (your
tokens, readable by you alone). Each server keeps its own.

| Variable         | What it sets                                                         |
| ---------------- | -------------------------------------------------------------------- |
| `HANA_SERVER`    | The Hana it talks to (`https://hana.one` when none is set)           |
| `HANA_CLIENT_ID` | The OAuth client it signs in as (Hana CLI's when none is set)        |
| `HANA_LANG`      | Its language: `en`, `zh`, `ja` or `ko` (else `LC_ALL`, `LANG`, …)    |

Against a local stack: `HANA_SERVER=http://127.0.0.1:8888` and a client the
stack registered with `http://127.0.0.1:8976/callback` as a redirect URI.

## From a checkout of HanaWeb

Its source is `tools/hana-cli` of HanaWeb, which `hana-one/hana` copies into
`cli/` and publishes from: `pnpm hana help`, or `node tools/hana-cli/bin/hana.js help`.
