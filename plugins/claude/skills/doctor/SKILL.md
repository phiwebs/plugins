---
name: doctor
description: >
  Check the PhiWebs plugin's two servers, the local pwf server (CLI version,
  signed in) and the remote Guide server (connected, authorised), and report on
  each. Use when the user asks to check or diagnose the PhiWebs plugin, a
  guide_* tool is refused or missing, pwf login or pwf add does not work, or
  they ask whether pwf is signed in.
allowed-tools: mcp__plugin_phiwebs_guide__guide_process, Bash(npx -y @pwfabric/cli@5.4.0 --version), Bash(npx -y @pwfabric/cli@5.4.0 whoami), Bash(pwf --version), Bash(pwf whoami), Bash(node --version)
---

Run the check now, without asking for confirmation. Check the plugin's two
servers and report on each **separately**. One works without the other: the
local `pwf` server works on files, and Guide is knowledge only. Run every
probe, carry on past a failure, and report each.

## Part 1: Local `pwf` server and CLI

1. **It started.** If `mcp__plugin_phiwebs_pwf__pwf_*` tools are listed, the
   server is running. If none are listed, it did not start: it needs Node 22
   or later (`node --version`) and npm access the first time. Restart Claude
   after fixing that.
2. **CLI version** (where there is a shell): run `pwf --version`, or
   `npx -y @pwfabric/cli@5.4.0 --version` when `pwf` is not installed. The
   plugin's server uses the version pinned in `.mcp.json`. An installed `pwf`
   of another major (4.x) is a `!`: it does not build the 5.0 apps the server
   makes. The fix is `npm i -g @pwfabric/cli@5.4.0`.
3. **Signed in.** Run `pwf whoami` (or the `npx` form). It prints the e-mail
   and organisation, or exits 1 when nobody is signed in. Report **signed in
   as ... (organisation)** or **not signed in**. Not being signed in is a `!`
   when the person wants to add or update licensed packs, and information
   otherwise: creating an app needs no sign-in. To sign in, the person runs `pwf login` in a terminal; it opens
   the browser. A session made by an earlier CLI is not read: sign in again.
   Never ask for or print a token.

## Part 2: Remote `guide` server (mcp.phiwebs.com)

4. **Connected and authorised.** Call
   `mcp__plugin_phiwebs_guide__guide_process`; it only reads.
   - An answer with the build steps means connected and authorised.
   - An authentication error, or no `mcp__plugin_phiwebs_guide__*` tools,
     means not connected. Tell the person how to connect (below). For someone
     who only works from files, this is information.
   - The sign-in can work and Guide still have nothing for the organisation.
     Read the answer's text, not only `isError` (the same case may or may not
     be flagged as an error). "... the Guide has nothing to serve"
     (`GUIDE_NOT_ENTITLED`): the organisation has no plan in force and no
     product inside its 12 months of updates. `GUIDE_QUOTA_REACHED`: the
     month's questions are used up, or the licence has none (a pack bought on
     its own). `RATE_LIMITED`: very many different answers in a few days slowed
     the organisation down; wait a minute between calls. "This part of the
     Guide is in the paid plans" is not a fault: Guide works at its basic
     level. Say which; do not retry.
5. **Which tools.** List the `guide_*` and `market_*` tools you can see. Expected:
   `guide_process`, `guide_plan`, `guide_design`, `guide_example`,
   `guide_block`, `guide_data`, `guide_check`, `guide_search`, `guide_unit`,
   `market_search`, `market_licences`, `market_download`.
   Name any that are missing. Do not call the others to test them.

## Report

- A header: **PASS** (both work), **WARN** (something works only in part, such
  as an old CLI or no sign-in), or **FAIL** (the local server does not start,
  or the person needs Guide and it is not connected).
- Two groups, **Local pwf** and **Guide**, one line per check:
  `✓ / ! / ✗ / ·  <check> — <detail>` (`·` for information).
- A short **What to do** for each `!` and `✗`.

## Connecting Guide

Guide signs in with the person's PhiWebs account (OAuth: Claude registers
itself and asks the person to approve; there is no key to paste).

- **Claude Code:** `/mcp` → `plugin:phiwebs:guide` → Authenticate (or clear
  authentication and authenticate again).
- **Claude Desktop, claude.ai, Cowork:** Settings → Connectors → add
  `https://mcp.phiwebs.com/mcp`, then connect.

Then retry the tool. Never guess block names: `pwf_describe_project` lists
them.
