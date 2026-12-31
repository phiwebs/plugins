# Connectors

The PhiWebs plugin registers two MCP servers in `.mcp.json`. Neither belongs
to the plugin: each has its own instructions and tool descriptions, which are
enough for any MCP client. The plugin adds skills and an agent on top.

| Server | Kind | What it needs | What it gives |
| --- | --- | --- | --- |
| `pwf` | local (stdio): `npx -y @pwfabric/cli@5.6.0 mcp` | Node 22 or later. No account to create and build an app; a licensed pack is added after `pwf login` | `pwf_*` tools for apps and packs on disk |
| `guide` | remote (Streamable HTTP): `https://mcp.phiwebs.com/mcp` | A PhiWebs account. You sign in (OAuth) when you connect; how much it answers depends on the organisation's plan | `guide_*` tools: design and block knowledge, read-only. `market_search` and `market_licences`: the market's catalogue and your licences, read-only. `market_download`: a short-lived link to a licensed pack; the download is recorded for the project |

## Without the plugin

Any MCP client can use the same servers directly.

**Guide: one URL.** Add `https://mcp.phiwebs.com/mcp` as a remote (HTTP) MCP
server or custom connector. The client discovers the sign-in by itself
(OAuth 2.1 through `https://auth.phiwebs.com`: discovery, dynamic client
registration, PKCE), so there is no key to paste.

```json
{
  "mcpServers": {
    "guide": { "type": "http", "url": "https://mcp.phiwebs.com/mcp" }
  }
}
```

- Claude Code: `claude mcp add --transport http guide https://mcp.phiwebs.com/mcp`
- VS Code (`.vscode/mcp.json`): `{ "servers": { "guide": { "type": "http", "url": "https://mcp.phiwebs.com/mcp" } } }`
- Cursor (`~/.cursor/mcp.json`): `{ "mcpServers": { "guide": { "url": "https://mcp.phiwebs.com/mcp" } } }`
- claude.ai, Claude Desktop, ChatGPT and other chat apps: add a custom
  connector with the URL above.

**Local server: one command.**

```json
{
  "mcpServers": {
    "pwf": { "command": "npx", "args": ["-y", "@pwfabric/cli@5.6.0", "mcp"] }
  }
}
```

- Claude Code: `claude mcp add pwf -- npx -y @pwfabric/cli@5.6.0 mcp`

How to sign in, and what each server needs: see the README ("Sign in") and the
`doctor` skill.
