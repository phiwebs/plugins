---
name: local
description: >
  Use when the user builds a PhiWebs or PWFabric app or pack on their own
  disk, names pwf or the PWFabric engine, or the folder holds one (pwpack.json,
  .pwf/): create, preview (pwf dev), validate, build, install licensed packs
  (pwf add @pwpack/...), keep them current (pwf outdated, pwf update), check a
  licence file (pwf licence verify), sign in (pwf login), or add pages, fonts,
  images, languages or records.
---

# Building on disk with `pwf`

PWFabric is the engine PhiWebs apps run on. The plugin's `pwf` server
(`npx -y @pwfabric/cli@5.5.0 mcp`) does the file work on this
computer. It reaches the network only to download a licensed pack by its id,
after the person has signed in with `pwf login`. Its instructions give the
order of work, and each answer names the next step. This skill adds what is
specific to working from Claude: **the knowledge comes from the `guide`
server, the packs from the person's licence, the files from `pwf`.**

## Order of work

1. **Signed in?** A new app needs no sign-in: its foundation ships with `pwf`.
   Licensed packs do: `pwf whoami` (below), and if nobody is signed in, the
   person runs `pwf login`.
2. **Ask Guide before you write.** Call `guide_process` once. For a new app
   its answer holds the steps and the list of worked parts: open the parts
   that do what the owner needs and fit them to this app. A part is an
   example; its trade, words and accounts are yours to change, what its access
   rules and unique keys protect is not. The table below says which Guide tool
   answers which question. Guide is read-only knowledge; it never touches the
   project. Put no password, key or personal data in a question.
3. **Create or change the app** with the `pwf_*` tools and your file tools.
4. **Check** with `pwf_validate` after every change, then `guide_check` for
   the look-and-fix loop.

## Guide: which tool, when

| You need | Call |
|---|---|
| The steps, with the list of worked parts for a new app (call first) | `guide_process {mode: "new" \| "change"}` |
| The list of worked parts again | `guide_plan {}` |
| One part of the list in full | `guide_unit {handle}` with its id from the list, such as `solution/limited-places` |
| What pages, packs and data a kind of app needs, and what to ask the owner | `guide_plan {app_type, part: "recipe" \| "questions" \| "composition", page?}` |
| The look: 3 looks for the app type, then the files of the chosen one. A required step before building when Guide is connected | `guide_design {app_type, project_seed, brief?}` first, then again with `look`, `palette`, `fonts`, `hero` |
| A block or pattern in full, or candidates for a need ("FAQ", "pricing table") | `guide_block {id}` or `guide_block {need}` |
| A validated page or band fragment to copy the structure of | `guide_example {app_type, band}` |
| How records, forms, auth and sources work | `guide_data {topic}` |
| What no other tool names | `guide_search {query}` in English, then `guide_unit {handle}` with the handle printed beside a result (it lasts one hour) |
| What to look at after a build, or what a finding code means | `guide_check {stage: "first" \| "change" \| "behaviour"}` or `guide_check {code}` |

Use `project_seed` = a stable id for this project (the folder name), the same
on every call. Give the owner's real brand cues as `brief`. Guide gives
structure and options: replace every sample word with the owner's own, and
let `pwf_validate` and the screenshots, not Guide, decide whether a page is
done. If Guide says it has nothing on a question, say so and decide with the
person; do not invent a block name.

How much Guide answers depends on the organisation's plan: every plan has the
basic level (the build process, records and forms, finding codes, the
foundation's blocks), the paid plans have all of it. An answer that says its
part is in the paid plans names what is there: tell the person once, then go
on with what the basic level and `pwf_describe_block` give. Do not ask again
in other words.

Guide also shows patterns: whole bands and pages written as receipts. When it
gives one, write it into the page yourself and use the blocks of the packs the
app has pinned. A pattern is knowledge, not a pack to install.

If a `guide_*` tool is refused as not authorised, the person has not connected
the `guide` server yet: see the `doctor` skill. Somebody who does not
want to connect it can still build with the `pwf` server alone:
`pwf_describe_project` lists the blocks and `pwf_describe_block` gives each one's
props and knowledge; you choose the look yourself.

## The tools

| Step | Tool |
|---|---|
| New app, on the foundation that ships with `pwf` (set `foundation` only for another one) | `pwf_create_app {projectDir, foundation?}` |
| What the folder holds, and the blocks and props the packs offer (call before writing a page) | `pwf_describe_project {projectDir}` |
| One block in full: every prop's schema and default, the words it reads of the app's messages and when, and its knowledge (what it composes with, what not to do) — call before placing a block you have not used | `pwf_describe_block {projectDir, type}` |
| Install another pack: a `.pwpack` file or folder, or a licensed pack id such as `@pwpack/phiwebs/widgets` (signed in) | `pwf_add_pack {projectDir, pack}` |
| A block of the folder's own | `pwf_add_block {projectDir, block: "<category>/<type>"}` |
| An outside API the app reads (never its key) and, optionally, a page source that reads through it | `pwf_add_connection {projectDir, name, origin, auth, page?, source?, path?}` |
| Check (after every change) | `pwf_validate {projectDir}` |
| Static site | `pwf_build {projectDir}` |
| `.pwpack` archive | `pwf_pack {projectDir}` |

`projectDir` is always an absolute path. You write the pages
(`app/surfaces/*.receipt.json`) and the messages (`app/plan.json`) yourself
with your file tools. The app writes every word, and `pwf_validate` reports
any missing text by code.

Each finding has a number and a name (`PWF1201 MESSAGES_MISSING`). Give either
to `guide_check {code}` for the fix. Before placing a block, set the words
`pwf_describe_block` lists for it (`Words the app must set`), so
`MESSAGES_MISSING` does not come back after the first check.

Findings new in 5.3.0 that an older page can hit:

- Errors: `PWF3011 WRITE_VALUES_MISSING` (a `create` or `update` write with
  no `values` outside a form's `onSubmitAction`), `PWF3012
  WHEN_TRUE_ACTION_REFUSED`, `PWF6113 MAP_EXPRESSION_COMPUTED` (write the
  `map` expression as text: `map(rows, 'item.x * rate', { rate: state.rate })`,
  or `pluck` a field), `PWF6110 BLOCK_STYLE_EXPRESSION` (no `{{…}}` in
  `style`), `PWF6108 BLOCK_PROP_BINDING_SOURCE` (a prop bound to a root its
  `bindableFrom` does not name), `PWF3008 SOURCE_RECORD_ID_INVALID`, `PWF4107
  ACCESS_VIEW_MISSING`, and `PWF1303 PLAN_TITLE_TEMPLATE_INVALID` for a
  `{{…}}` in `titleTemplate`.
- Warnings: `PWF6111 BLOCK_KEY_UNKNOWN` (a member the block node does not
  have, such as `events` on a button), `PWF3010 STATIC_DATA_EXPRESSION`,
  `PWF3108 ENTITY_FIELD_RULE`, `PWF6109 FRAME_ORIGIN_UNKNOWN`, `PWF4106
  ACCESS_CREATE_CANNOT_ASSIGN`.

New in 5.4.0, an error: `PWF1307 PLAN_FRAME_ANCESTORS_INVALID` (an entry of
`frameAncestors` in `app/plan.json`, the sites that may show the app in a
frame, is not an exact origin: `https`, a lower-case host and an optional
port, with no path and no wildcard).
Without the list no site may frame a built app.

New in 5.3.2, both warnings: `PWF6115 EXPRESSION_NAME_UNKNOWN` (a `{{…}}`
reads a name nothing on the page provides, often a misspelled source id;
braces meant as text are written `{{'{{'}}Product}}`) and `PWF5015
THEME_VALUE_UNSAFE` (a theme value that could end its CSS rule is left out).

## What the app's files hold

- **Identity**: `pwpack.json` says `"formatVersion": "1.3"` and
  `"runtime": "5"`, and pins each pack by version and content hash.
- **Pages**: `app/surfaces/<key>.receipt.json`. A new page is also listed in
  `pwpack.json` `app.surfaceOrder` and, when `app/plan.json` has `surfaces`,
  there too (`APP_PLAN_SURFACE_MISMATCH` otherwise); `pwf page add` writes all
  three. A page's `path` can differ per
  language, and a page with `"layout": false` is drawn without the layout.
- **Layout**: `app/layout.receipt.json` wraps every page. It holds the chrome
  (navbar, footer) and exactly one `{ "type": "pw:page" }` block where the page
  goes; its blocks stay mounted from page to page.
- **Words**: `app/plan.json` `messages`, or with several languages
  `locales`, `defaultLocale` and one `app/messages/<lang>.json` per language.
  A receipt names a message with `{{t('<id>')}}`; messages take plurals
  (`{n, plural, one {# item} other {# items}}`). `titleTemplate` in the plan
  (`"%s · Acme Bakery"`) titles every page.
- **Fonts**: the app's own WOFF2 files under `media/fonts/`, listed in the
  theme's `fonts`. There is no font service: a family with no files is drawn
  in its fallback (`FONT_FILES_MISSING`). Add fonts with `pwf font add`.
- **Images**: files in `media/`, recorded in `media/provenance.json`; add them
  with `pwf media add`. `brand.favicon` is `media/<file>`, a file of `public/`
  or an `https://` address (`FAVICON_INVALID` otherwise).
- **Records**: `app/content/<type>.json`, typed by
  `app/definitions/entities.json`.
- **Sign-in and who may do what**: `app/definitions/auth.json`. With a
  `password` door always state `registration` (`open`, `invite` or
  `closed`), and write an access rule for every record type: a type with no
  rule is closed to everyone. `methods` holds `password` and nothing else;
  Google, GitHub and a company's own sign-in are entries of `providers`
  (`AUTH_METHOD_INVALID` stops the build otherwise). When the brief does not say who may make
  an account, ask. `guide_data {topic: "auth"}` has the shapes.
- **One record**: a source with `recordId` (`"{{state.id}}"`) reads one
  record and binds the object (`{{booking.name}}`); an `entity` one needs a
  `view` grant, not `list`.
- **Actions** (on a `button` or `chip`, or in a behaviour): besides `write`,
  `navigate` and the rest, `print`, `copy` (`text` to the clipboard) and
  `share` (`url` through the device's share sheet, else copied), each with
  `resultKey` and `errorKey`. Add `onError` to a `write` for what happens
  when it fails. A behaviour with `event: "when:true"` and `when` runs its
  actions each time the expression turns true; it runs page actions only
  (state, sources, an in-app `navigate`, `print`, `copy`, `share`), never a
  write, a capability, a download or sign-in.
- **Forms**: a `form`'s `submissionRef` names a field it sends a reference
  under, one per filled-in form and the same on a resend, so the server can
  tell a form sent twice. `newId()` gives a fresh URL-safe id in an
  expression. `input`, `select` and `textarea` take `value` from state
  (`"{{state.<stateKey>}}"`); a control with only `stateKey` shows what the
  state already holds.
- **Clock**: `today()` and `now()` (to the minute, `YYYY-MM-DDTHH:mm`) are
  empty in the built first frame and filled once the page runs in the
  browser, then again every minute. Do not let a page's first look depend on
  them: a heading that reads `today()` is empty in the built HTML.
- **Lists**: `repeat` on any block, with `repeatEmpty` for the empty state and
  `repeatLoading` for the skeleton. There is no `repeater` block.
- **Position keys** (`position`, `top`, `zIndex`, `alignSelf`, …) in a block's
  `style` apply to its wrapper. A sticky block in a stretched row needs
  `alignSelf: "start"`; a sticky navbar is
  `"style": { "position": "sticky", "top": 0, "zIndex": 100 }`.

## Commands in a terminal

The `pwf` server's tools cover create, describe, add, validate, build and
pack. The rest are `pwf` commands. Nothing installs a `pwf` binary: run
them from the project folder as `npx -y @pwfabric/cli@5.5.0 <command>`. The
short form `pwf <command>` used below works only when the person installed
the CLI globally (`npm i -g @pwfabric/cli@5.5.0`). Guide writes the short form
too: use the `npx` form there as well when `pwf` is not found. In Claude Code run them
yourself; elsewhere, ask the person to. Run `pwf_validate` after each one that
writes.

```bash
pwf font add Inter --from npm:@fontsource/inter --weight 400 --weight 700
                                   # or --from a .woff2 file or folder, or an https:// address
pwf media add ./hero.jpg --alt "The bakery at dawn"   # or an https:// address
pwf locale add de                  # first add converts a one-language app
pwf locale status                  # missing and empty ids per language
pwf page add pricing --title "Pricing"                # empty, or --pattern <name> --slot NAME=value
pwf records import Product ./products.csv             # all or nothing; --replace to overwrite
pwf records export Product --format csv --out products.csv
pwf upgrade --check --from ./my-pack-1.1.0.pwpack     # what a newer pack build drops and the words it newly asks for; without --check it re-pins
pwf doctor                         # runtime, pinned packs, routing, languages, font files, session
pwf check                          # on a build: broken links and page weight (--hydration with Playwright)
pwf check --links                  # links only; a link to a file the build lacks (/feed.xml) is listed apart, as one the server must answer, not a failure
pwf compare ./old-build ./new-build                   # addresses the new build lost
pwf archive                        # the built app as one <name>-<version>.pwapp file to deliver; run pwf build first
pwf shoot --widths 390,1440 --theme light,dark        # full-page screenshots of a build (needs Playwright)
```

`pwf doctor` is the first step when a pinned pack is not cached
(`PIN_NOT_CACHED`), not made for this engine (`RUNTIME_CONTRACT_EXCLUDED`)
or no longer the bytes its pin names (`PIN_HASH_MISMATCH`): it prints the
fix. Show the person the screenshots `pwf shoot` writes (under
`.pwf/shots/`) before saying a page is done.

## Licensed packs

Every app stands on `@pwpack/foundation`, which ships with `pwf`: creating an
app needs no account and no network. The occasional blocks (charts, maps,
calendars, money, copy button, consent banner) are in
`@pwpack/phiwebs/widgets`, ready themes in `@pwpack/phiwebs/themes`. Those
and every other pack come from the PhiWebs market with the licence of the
person's organisation. The person signs in once in a terminal; then packs are
added by id, from the app folder:

```bash
pwf login                          # opens the browser; pwf whoami shows who, pwf logout signs out
pwf create my-shop                 # on the foundation that ships with pwf, no sign-in (--foundation <pack id|file|folder> names another)
pwf add @pwpack/phiwebs/widgets    # the newest version the licence covers (or ...widgets@<version>)
pwf outdated                       # each pinned market pack: pinned, newest, newest licensed
pwf update                         # move pins to the newest licensed version (pwf update <pack id> for one; --check only reports)
pwf licence verify licence.json    # check a signed licence file offline: organisation, grants, coversUntil
```

`pwf_add_pack {projectDir, pack: "@pwpack/<handle>/<name>"}` does the same as `pwf add`
from the tool side once the person is signed in. Run `pwf outdated` before a
larger piece of work and offer `pwf update` when a pack is behind; read what
the update reports (removed blocks or props, the changelog) to the person
before you rely on the new version, and run `pwf_validate` after it.

When `pwf` is not signed in but Guide is connected, the `guide` server can do
the same: `market_licences` says which packs the organisation may use, and
`market_download {pack, project_id}` gives a link that lasts five minutes.
`project_id` is `projectId` in the app's `pwpack.json`, exactly as written
there. Save the file, compare its sha256 with the answer, then
`pwf add <file>`. Do not show or store the link. The download is recorded for
that project. Set `confirm_binding` only when a refusal asks for it and the
person has agreed: it ties an app licence to this one project for good.
`market_search` lists what the market has; use it when the person asks.

Refusals come with the fix; relay them in plain words. `NOT_ENTITLED` ("this
organisation has no licence for the pack"; the fix says to get one at
https://phiwebs.com, a subscription or a one-off purchase). `NOT_FOUND`
("unknown pack"): the market has no such id or version, so check the id
(`@pwpack/<handle>/<name>`, e.g. `@pwpack/phiwebs/widgets`) and the version. `VERSION_OUTSIDE_WINDOW`: the yearly maintenance plan does
not cover that version; the newest covered one is used instead, or the
person renews. `PACK_SCOPED_TO_APP` ("This pack is licensed for another project (an
app you bought)"): the organisation bought the pack only for another project's
app; to use it here it needs to buy the pack, or the PhiWebs Plan that
includes it, then try again. `DOWNLOADS_SUSPENDED`: downloads are paused on the account.
`NOT_SIGNED_IN` ("needs PhiWebs, and pwf is not signed in"): ask for `pwf login`. Never ask for, store or print a token;
the CLI keeps its own session.

## An app made with 4.x

`pwf` 5 builds 5.0 folders only. When `pwf_validate` reports
`RUNTIME_CONTRACT_EXCLUDED`, `LAYOUT_ROOTLESS` or blocks that are gone, the app
was made with an older engine. Work on a copy, keep the last working build,
and follow https://github.com/pwfabric/pwfabric/blob/v5.5.0/MIGRATION-5.md.
The usual changes: `"runtime": "5"` in `pwpack.json`; every pinned pack
moved to its 5.0 version; `repeater` becomes `repeat`; the navbar's
call-to-action is a button child; `money`, `copy-button`, `otp-input` and
`consent-banner` come from widgets. Changing the version field by hand is not
a migration.

## Previewing: `pwf dev` in a terminal

The tools never start a server. In Claude Code, start the dev server in the
background from the project folder and give the person the address:

```bash
npx -y @pwfabric/cli@5.5.0 dev        # or `pwf dev` when pwf is installed
```

It serves http://127.0.0.1:4600, rebuilds on every change and shows build
errors in the page. Leave it running while you edit, and stop it when the
person is done. Where there is no shell (Desktop, Cowork), ask the person to
run it.

## Output

`pwf_build` writes the built app to its output folder. To hand it over as one
file, run `pwf archive` after the build: it writes a `.pwapp`, which `pwf run`
opens, and prints its size and SHA-256. It builds nothing itself:
`OUTPUT_MISSING` means there is no build yet, and `OUTPUT_INCOMPLETE` that the
build lacks a file or was changed, so build again. What the person does
with the folder or the file is their own choice; PhiWebs does not host customer apps and
nothing here sends an app anywhere.

## Notes

- `.pwf/` holds cached packs and build output. It is git-ignored; never edit
  it by hand: a changed pack no longer matches its pin and the build refuses it.
- Reference: https://pwfabric.com/cli, https://pwfabric.com/specification, and
  `pwf <command> --help`.
