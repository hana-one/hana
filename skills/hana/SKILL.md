---
name: hana
description: Work in Hana (hana.one) as the person at this computer, through Hana's MCP server. Use it when they mention Hana, their studio or store there, a class, a pass, a booking, payroll, or their own orders and registrations, as a store's Owner or staff or as a customer.
---

# Hana

Hana runs stores: classes and their sessions, passes, appointments, rentals,
payroll, a store's page. Its tools come from Hana's MCP server `hana`
(`https://hana.one/api/mcp`). Signed in, the agent is the person: each tool
does what they may do on Hana's own pages, no more, and Hana decides what
that is. Say what a tool answered in the person's words; never claim a write
was done before its answer says so.

## Signing in

Until the person signs in, only what every store shows anyone can be read
(`catalog_search`, `product_buying_options`, the `booking_` reads,
`rental_place_search`, `hours_list`), and every other tool answers that a
sign-in is needed. Then tell the person how, in the program they use:

- Claude Code: `/mcp`, pick `plugin:hana:hana`, then Authenticate.
- Codex: `codex mcp login hana`.
- Antigravity: `/plugin`, expand hana under Installed, then Sign in.
- `hana mcp` (the `@hana-one/cli` package over stdio): call its `sign_in` tool.

Their browser opens Hana and asks "Allow … to use Hana as you?"; once they
accept, their own tools are there.

## Where to start

Call `store_list` first. It names the stores the person can act at or has
something at, each by its handle, with what they are there; every other tool
names its store by that handle (`store`). `you.store` is the person's own
page:

- Their own reads at `you.store` read every store's: `my_registration_list`
  (their orders and places, as My orders lists them), `my_pass_list`,
  `my_visit_list`, `my_subscription_list`. Called at one store's handle, they
  read that store's alone.
- `my_class_list` names the classes the person teaches, at one store.
- `profile_save` changes the person's own profile.

## A store's work

A write is saved as the person's draft unless the call passes `submit: true`.
A draft changes nothing: `draft_preview` says what submitting it would do,
`draft_submit` files it, `draft_discard` drops it. Prefer a draft and its
preview when the person has not said exactly what to do, and submit once they
agreed. What is filed may still wait for whoever decides it (a request): say
so when the answer says so.

- A write that names `draftId` takes an id the agent makes (a new UUID) for a
  new draft, and the same id again to change that draft or retry the call.
- A write done at once takes `replayKey`, a new UUID for each thing done: a
  retry with the same key answers the first call's answer and does nothing
  twice. Make a new key only for a new act.
- `brand_profile_save` is the Owner's: a store's name, short name, tagline,
  about text and contacts. A field left out stays as it is, and a text changes
  only in the languages given: a language given "" is taken out, the others
  stay, and null clears the text. Its picture is changed by the address of a
  picture (`picture_url`): an https address of a JPEG, PNG, WebP or GIF of at
  most 5 MB on a public web page; a file on the person's own machine is
  uploaded on Hana's page instead. A store takes its handle on Hana's page when
  it goes live, and keeps it.

## Money and places

- `registration_create` registers the person for a class with a pass they
  already hold: one place, for them, and nothing charged. When no pass of
  theirs pays for it, nothing is ordered and the answer names the page where
  they buy it themselves: give them that page.
- Nothing here charges a card. A payment is always made by the person on
  Hana's own page, and a tool that needs one answers that page.
- Cancelling a registration, returning money or changing a pass follows the
  store's own policy, which the answer states; read it back to the person.

## When an answer refuses

A refusal (`ok: false`) carries a code and words for the person. Do not retry
a refusal unchanged: say it, and what would change it (a sign-in, a role at
the store, a page to open). A store's handle that is not in `store_list` is
not the person's to act at.
