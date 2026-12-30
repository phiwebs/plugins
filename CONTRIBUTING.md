# Contributing

Each plugin is a folder under `plugins/` that is complete alone: it is installed
without the rest of the repository, so it has its own README, LICENSE and
NOTICE and links to nothing outside it by a relative path. The Claude plugin is
`plugins/claude`; the paths below are inside that folder, and the commands run
in the root of the repository. The root holds the marketplace file
(`.claude-plugin/marketplace.json`), which points at the folder.

The Claude plugin ships no code of its own: it is a manifest, the two servers in
`.mcp.json`, skills, an agent and docs. Its version lives in one place,
`.claude-plugin/plugin.json`.

## Making a release

Needs Node 22 and pnpm 10.

```bash
pnpm run release                        # pack → dist/phiwebs-v<version>.zip, then verify it
node scripts/verify-pack.mjs --server   # also start the local server from npm
```

`pnpm run release` runs `scripts/pack.mjs` and `scripts/verify-pack.mjs`. The
check covers the zip, the two servers, the tool names the skills use and that
every `@pwfabric/cli@<version>` in the docs matches `.mcp.json`.

To check against a local CLI build instead of the npm one (offline), set the
command the `pwf` server starts; the default stays the `.mcp.json` one:

```bash
PWF_MCP_COMMAND=node PWF_MCP_ARGS="C:/path/to/packages/cli/dist/bin.js mcp" \
  node scripts/verify-pack.mjs --server
```

The arguments are split on spaces and the command runs through a shell on
Windows, so use a path without spaces.

To move to a new CLI release, change the version in `.mcp.json` and in every
place the check names, then bump the plugin version in
`.claude-plugin/plugin.json`.

## Moving the pin

Change `@pwfabric/cli@<version>` to the new release everywhere it appears
(`.mcp.json`, README, CONNECTORS, the skills; the check lists any stray one),
run `node scripts/verify-pack.mjs --server` against the real npm package and
`/phiwebs:doctor` on a signed-in machine, bump the plugin version and release.
The pin is the engine major Guide teaches (5.x) and the one the packs on the
market are built for. Move the three together: Guide's answers do not fit an
older CLI. The `pwf` server's args are `-y @pwfabric/cli@<version> mcp` with nothing after `mcp`.

## Commits

Commits follow [Conventional Commits](https://www.conventionalcommits.org)
(`feat:`, `fix:`, `docs:`, …); a pull request is merged by squash, so
its title becomes the commit message, and `commitlint.config.cjs` checks that
title.
