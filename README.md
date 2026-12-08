# Hana for Claude Code, Codex and Antigravity

[Hana](https://hana.one) runs studios and stores: classes, passes,
appointments, payroll. This plugin connects your coding agent to Hana's MCP
server, `https://hana.one/api/mcp`, and teaches it how Hana works, so you can
ask it to work in Hana as yourself:

- **As a store's Owner or staff**: change your store's name, about text and
  contacts; read a day's classes and who comes; cancel or move a class; record
  payroll.
- **As a customer**: read your orders, passes and visits at every store, and
  register for a class a pass of yours pays for.

What the agent may do is what you may do on Hana's own pages, signed in. A
store's write is saved as your draft until you or the agent submit it, and
nothing charges a card: a payment is always made on Hana's page.

## Install

**Claude Code**

```sh
claude plugin marketplace add hana-one/hana
claude plugin install hana@hana
```

Then run `/mcp`, choose `plugin:hana:hana` and Authenticate.

**Codex**

```sh
codex plugin marketplace add hana-one/hana
codex plugin add hana@hana
```

Codex signs you in when it installs the plugin; `codex mcp login hana` signs
you in again.

**Antigravity**

```sh
agy plugin install https://github.com/hana-one/hana
```

Then open `/plugin`, expand hana under Installed and choose Sign in.

**Any other MCP client** runs the server on stdio, with nothing to configure:

```sh
npx -y @hana-one/cli mcp
```

It starts signed out and offers a `sign_in` tool; [`cli/`](cli/README.md) says
more, and how to use `hana` from a terminal.

Signing in opens your browser at Hana, which asks whether the program may use
Hana as you. Until you accept, the agent reads only what every store shows
anyone: classes, prices, appointments and opening hours.

## What is here

| Path | For |
| --- | --- |
| `.claude-plugin/`, `.mcp.json` | Claude Code |
| `.codex-plugin/`, `.agents/plugins/` | Codex |
| `.antigravity-plugin/`, `mcp_config.json` | Antigravity |
| `skills/hana/` | How to work in Hana, for all three |
| `cli/` | `@hana-one/cli` on npm: `hana` and `hana mcp` |
| `server.json` | `one.hana/hana` in the MCP Registry |

This repository is made from Hana's own source each time Hana publishes it:
a change made here is replaced by the next. Tell us what you need at
[hana.one/help](https://hana.one/help).
