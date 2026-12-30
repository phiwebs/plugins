# PhiWebs plugin

**Build web apps on your own computer with Claude and PWFabric.** Say what the
app must do. Claude creates the project, writes the pages, checks and builds
them with the PWFabric command line, `pwf`, and asks **Guide**, PhiWebs'
knowledge service, how to make parts such as booking, orders, approvals and
accounts. The app stays on your disk.

Things to ask for:

- "Build a booking site for a small hair salon, where nobody can take a time
  that is already taken."
- "Make an internal page where staff ask for leave and a manager approves it
  with a reason."
- "Check the app in this folder and fix what the validator reports."
- "Review my pack before I share it."

You can create and build an app without an account. Guide needs a PhiWebs
account; every plan includes its basic level. The packs PhiWebs sells (more
blocks and themes) need a licence, and this plugin installs the ones your
organisation has. Any MCP client can use the two servers directly (see
[CONNECTORS.md](CONNECTORS.md)).

1. **Registers two servers:**
   - `pwf`, the PWFabric CLI's local server
     (`npx -y @pwfabric/cli@5.4.0 mcp`). It creates, checks,
     builds and packs apps and packs on your disk.
   - `guide`, the Guide server (`https://mcp.phiwebs.com/mcp`), served by the
     PhiWebs market. It answers with design and block knowledge, searches the
     market and links to the packs you are licensed for. It never touches your
     files.
2. **Adds workflow on top:** skills for building locally with Guide, for
   installing and updating licensed packs, and for checking your setup
   (`/phiwebs:doctor`), plus an agent that reviews a pack before it is packed.

## What's inside

| Component | What it is |
| --- | --- |
| **`pwf` server** (local, stdio) | `pwf_create_app`, `pwf_create_pack`, `pwf_describe_project`, `pwf_describe_block`, `pwf_add_pack`, `pwf_add_block`, `pwf_add_connection`, `pwf_validate`, `pwf_build`, `pwf_pack` |
| **`guide` server** (remote, OAuth) | `guide_process`, `guide_plan`, `guide_design`, `guide_example`, `guide_block`, `guide_data`, `guide_check`, `guide_search`, `guide_unit` (read-only knowledge) · `market_search`, `market_licences` (read-only) · `market_download` (a short-lived link to a licensed pack; PhiWebs records the download for the project) |
| **3 skills** | `local` builds on disk with `pwf` and Guide, installs and updates licensed packs · `authoring` covers blocks and packs · `doctor` checks both servers and your sign-in (`/phiwebs:doctor`) |
| **1 agent** | `block-reviewer` reviews a pack folder before it is packed |

## Install

The local server needs Node 22 or later. Your client fetches `@pwfabric/cli`
from npm the first time it starts the server.

- **From this repository's marketplace:**
  `/plugin marketplace add phiwebs/plugins`, then
  `/plugin install phiwebs@phiwebs`
- **From a zip, for one session:** make it from a clone of this repository
  (`node scripts/pack.mjs`, in its root, writes `dist/phiwebs-v<version>.zip`), then
  `claude --plugin-dir dist/phiwebs-v<version>.zip`
- **Claude Desktop / Cowork, from a zip:** Customize → **Plugins** → "Add plugins" →
  **Upload a file** → choose that zip

The first start downloads the CLI and can take a minute. If the `pwf_*` tools
are missing after that, restart.

## Sign in

Two separate sign-ins, both with your PhiWebs account:

- **Guide:** in Claude Code, `/mcp` → `plugin:phiwebs:guide` → Authenticate.
  In Claude Desktop, claude.ai or Cowork, add `https://mcp.phiwebs.com/mcp`
  as a connector and connect. Your client registers itself and you approve
  it in the browser; there is no key to paste. Every plan has Guide's basic
  level; the paid plans have all of it.
- **Packs:** in a terminal, `pwf login`. It opens the browser to sign in. A
  new app needs no sign-in: the foundation pack ships with `pwf`.
  `pwf whoami` shows who and which organisation, `pwf logout` signs out.

Then, from your app folder:

```bash
pwf add @pwpack/phiwebs/widgets  # a pack your licence covers
pwf outdated                     # pinned, newest, newest licensed
pwf update                       # move to the newest licensed versions
pwf licence verify licence.json  # check a signed licence file offline
```

Run **`/phiwebs:doctor`** to check the CLI version, whether you are signed in,
and whether Guide is connected and authorised.

### Which CLI version

`.mcp.json` pins `@pwfabric/cli@5.4.0`, which ships foundation 4.4.3. The
licensed packs released for it are widgets 6.2.2 and themes 2.3.1. It creates
and builds PWFabric 5 apps and packs; an app made with 4.x has to be moved first
([how](https://github.com/pwfabric/pwfabric/blob/v5.4.0/MIGRATION-5.md)). The
pin moves with each release; see
[CONTRIBUTING.md](https://github.com/phiwebs/plugins/blob/main/CONTRIBUTING.md).

## What it runs and what it sends

- **Runs:** only the local server, `npx -y @pwfabric/cli@5.4.0 mcp`,
  at the exact version written in `.mcp.json`. The plugin has no hooks and no
  code of its own.
- **Local server:** reads and writes only inside the project folder each tool
  is given. It reaches the network only to download a licensed pack by its id
  after you have signed in (`api.phiwebs.com`).
- **In a terminal:** `pwf login` signs in through the browser
  (`auth.phiwebs.com`); `pwf add @pwpack/<handle>/<name>`, `pwf outdated` and
  `pwf update` talk to the PhiWebs market (`api.phiwebs.com`);
  `pwf licence verify` works offline once it has the licence key;
  `pwf font add` and `pwf media add` fetch only what you name: an npm
  package (`registry.npmjs.org`) or an `https://` address.
- **Hosts it declares** (`network.hosts` in `.claude-plugin/plugin.json`):
  `mcp.phiwebs.com` (Guide), `auth.phiwebs.com` (sign-in), `api.phiwebs.com`
  (the pack market) and `registry.npmjs.org` (the CLI).
- **Guide:** your client talks to `https://mcp.phiwebs.com/mcp` with the OAuth
  access you approved. The questions and design briefs you send are processed
  by PhiWebs under its [privacy notice](https://phiwebs.com/privacy/). PhiWebs
  does not store the text of a question. For each call it keeps your
  organisation, the tool used, the matched terms, the entries returned and the
  time for 90 days, and it counts the calls of each month. `market_download`
  also sends the app's project id; the download is kept as a licence record.
- **No telemetry.** The plugin collects nothing about you or your use of it.
- **Updating:** a new CLI release reaches you with a new plugin version,
  because the CLI version is pinned.

## PWFabric

**PWFabric** ([pwfabric.com](https://pwfabric.com)) is the engine PhiWebs apps
run on, and `pwf` ([pwfabric.com/cli](https://pwfabric.com/cli)) is its
command line, which is also the local server. PhiWebs does not host your apps:
`pwf build` writes the built app to a folder you take from there.

## Help

Setup: [phiwebs.com/docs/guide](https://phiwebs.com/docs/guide/). Support:
support@phiwebs.com. Security reports: security@phiwebs.com.

## Contributing

See
[CONTRIBUTING.md](https://github.com/phiwebs/plugins/blob/main/CONTRIBUTING.md).

## Licence

This plugin is under the Apache License 2.0. See [LICENSE](LICENSE) and
[NOTICE](NOTICE). Copyright © 2026 PhiMajor Solutions.

What it works with has its own terms:

- **`pwf` and the foundation pack:** Apache License 2.0.
- **The engine a built app runs on** (the `@pwfabric` core, runtime, runner and
  compiler packages, which npm fetches with `pwf`): Business Source License 1.1.
  Creating, building and testing an app is open to everyone. Running one in
  production for a business, an organisation or a client needs a commercial
  licence: [pwfabric.com/licence](https://pwfabric.com/licence).
- **PhiWebs packs:** the licence you buy them with.
