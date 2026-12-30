import { execFileSync, spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

// Packaging verification for the PhiWebs plugin zip.
//
// Proves the DISTRIBUTED artifact is what the plugin is meant to be: a thin
// layer that registers two servers (the local `pwf` CLI server and the remote Guide server)
//      and adds skills and an agent.
//   1. the zip is valid, correctly named (.zip, #40414), and contains every
//      declared file (manifest at root, .mcp.json, skills, agents);
//   2. it ships no built code (no dist/, no tools/);
//   3. .mcp.json registers exactly the two servers: the local `pwf` server
//      (`npx -y @pwfabric/cli@<exact x.y.z> mcp`, stdio: only the
//      `pwf_*` tools) and the remote `guide` server
//      (https://mcp.phiwebs.com/mcp, http);
//   4. every MCP tool a skill or agent names belongs to one of those two
//      servers, and no retired tool name comes back;
//   5. every `@pwfabric/cli@X.Y.Z` in the repository's tracked text files is
//      the version .mcp.json starts;
//   6. with --server: the local server starts from the zip's .mcp.json (npx
//      fetches it from npm; PWF_MCP_COMMAND and PWF_MCP_ARGS replace that command) and answers the MCP handshake, tools/list and a
//      pwf_validate call.
//
// Pure Node — no deps, no `unzip` CLI, no MCP SDK.
// Run: node scripts/verify-pack.mjs [--server]   Exit 0 = PASS, 1 = FAIL.

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..')
const PLUGIN_DIR = 'plugins/claude'
const pluginRoot = join(repoRoot, PLUGIN_DIR)
const { version } = JSON.parse(readFileSync(join(pluginRoot, '.claude-plugin', 'plugin.json'), 'utf8'))
const zipPath = join(repoRoot, `dist/phiwebs-v${version}.zip`)
const runServer = process.argv.includes('--server')

const LOCAL_SERVER = 'pwf'
const REMOTE_SERVER = 'guide'
const REMOTE_URL = 'https://mcp.phiwebs.com/mcp'
// Tool names that were renamed or moved; none may come back in a skill,
// agent or doc.
const RETIRED = [
  'scaffold_block',
  'validate_manifest',
  'package_pwpack',
  'create_connection',
  'update_connection',
  'phiwebs_sign_in',
  'pwf_publish_pack',
  'install_pwpack',
  'start_turn',
  'follow_turn',
]

const results = []
const record = (status, name, detail) => {
  results.push({ status, name, detail })
  const icon = status === 'PASS' ? '✓' : status === 'WARN' ? '!' : '✗'
  console.log(`  ${icon} ${name}${detail ? ` — ${detail}` : ''}`)
}

// ─── Minimal STORED-zip reader (reverse of scripts/pack.mjs) ──────────────────

function readZipEntries(buf) {
  // Locate End Of Central Directory (scan back for 0x06054b50).
  let eocd = -1
  for (let i = buf.length - 22; i >= 0; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocd = i
      break
    }
  }
  if (eocd < 0) throw new Error('EOCD not found — not a zip')
  const count = buf.readUInt16LE(eocd + 10)
  let p = buf.readUInt32LE(eocd + 16) // central dir offset
  const entries = []
  for (let n = 0; n < count; n++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('bad central dir signature')
    const compSize = buf.readUInt32LE(p + 20)
    const nameLen = buf.readUInt16LE(p + 28)
    const extraLen = buf.readUInt16LE(p + 30)
    const commentLen = buf.readUInt16LE(p + 32)
    const lho = buf.readUInt32LE(p + 42)
    const name = buf.toString('utf8', p + 46, p + 46 + nameLen)
    // Local header: 30 bytes + name + extra → then STORED data.
    const lNameLen = buf.readUInt16LE(lho + 26)
    const lExtraLen = buf.readUInt16LE(lho + 28)
    const dataStart = lho + 30 + lNameLen + lExtraLen
    const data = buf.subarray(dataStart, dataStart + compSize)
    entries.push({ name, data })
    p += 46 + nameLen + extraLen + commentLen
  }
  return entries
}

// ─── Minimal MCP stdio client (newline-delimited JSON-RPC 2.0) ────────────────

function mcpClient(command, args, cwd) {
  // npx is a .cmd on Windows: it needs a shell there.
  const child = spawn(command, args, {
    cwd,
    stdio: ['pipe', 'pipe', 'pipe'],
    env: { ...process.env },
    shell: process.platform === 'win32',
  })
  let buf = ''
  const pending = new Map()
  let nextId = 1
  let stderr = ''
  child.stderr.on('data', (d) => {
    stderr += d.toString()
  })
  // A server that exits (npx found no such version, a crash) fails every
  // pending call at once instead of waiting for its timeout.
  child.on('exit', (code) => {
    for (const { reject } of pending.values()) reject(new Error(`server exited (code ${code})`))
    pending.clear()
  })
  child.stdout.on('data', (d) => {
    buf += d.toString()
    let nl
    while ((nl = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, nl).trim()
      buf = buf.slice(nl + 1)
      if (!line) continue
      let msg
      try {
        msg = JSON.parse(line)
      } catch {
        continue
      }
      if (msg.id != null && pending.has(msg.id)) {
        const { resolve, reject } = pending.get(msg.id)
        pending.delete(msg.id)
        msg.error ? reject(new Error(JSON.stringify(msg.error))) : resolve(msg.result)
      }
    }
  })
  const send = (method, params, timeoutMs = 15_000) =>
    new Promise((resolve, reject) => {
      const id = nextId++
      pending.set(id, { resolve, reject })
      child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n')
      setTimeout(() => {
        if (pending.has(id)) {
          pending.delete(id)
          reject(new Error(`timeout on ${method} (stderr: ${stderr.slice(0, 300)})`))
        }
      }, timeoutMs)
    })
  const notify = (method, params) =>
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method, params }) + '\n')
  const close = () => child.kill()
  return { send, notify, close, getStderr: () => stderr }
}

async function exerciseLocalServer(server, cwd) {
  const client = mcpClient(server.command, server.args ?? [], cwd)
  try {
    // The first start downloads the CLI from npm: allow it time.
    const init = await client.send(
      'initialize',
      { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'verify-pack', version } },
      180_000
    )
    client.notify('notifications/initialized', {})
    record('PASS', `${LOCAL_SERVER}: initialize handshake`, `${init?.serverInfo?.name ?? '?'} ${init?.serverInfo?.version ?? '?'}`)

    const list = await client.send('tools/list', {})
    const names = (list.tools ?? []).map((t) => t.name).sort()
    const expected = [
      'pwf_create_app',
      'pwf_create_pack',
      'pwf_describe_project',
      'pwf_describe_block',
      'pwf_add_pack',
      'pwf_add_block',
      'pwf_add_connection',
      'pwf_validate',
      'pwf_build',
      'pwf_pack',
    ]
    const missing = expected.filter((t) => !names.includes(t))
    // The local server serves nothing but the engine's own tools.
    const foreign = names.filter((t) => !expected.includes(t))
    record(foreign.length === 0 ? 'PASS' : 'FAIL', `${LOCAL_SERVER}: only the 10 pwf_* tools (no pwf_publish_pack)`, foreign.join(', '))
    record(
      missing.length === 0 ? 'PASS' : 'FAIL',
      `${LOCAL_SERVER}: tools/list`,
      missing.length ? `missing ${missing.join(', ')} (got ${names.join(', ')})` : names.join(', ')
    )

    // An empty folder is not a project: any answer proves the tool runs.
    const call = await client.send('tools/call', { name: 'pwf_validate', arguments: { projectDir: cwd } })
    const text = call?.content?.[0]?.text ?? ''
    record(text.length > 0 ? 'PASS' : 'FAIL', `${LOCAL_SERVER}: pwf_validate answers`, text.split('\n')[0].slice(0, 160))
  } catch (e) {
    record('FAIL', `${LOCAL_SERVER}: server`, `${e?.message ?? e} | stderr: ${client.getStderr().slice(0, 300)}`)
  } finally {
    client.close()
  }
}

// ─── Main ─────────────────────────────────────────────────────────────────────

console.log(`\nVerifying ${zipPath}\n`)

// One version source: plugin.json. No other manifest keeps a copy.
const pkgJson = JSON.parse(readFileSync(join(repoRoot, 'package.json'), 'utf8'))
const mktEntry = JSON.parse(readFileSync(join(repoRoot, '.claude-plugin', 'marketplace.json'), 'utf8')).plugins?.[0] ?? {}
const copies = [
  ['package.json', pkgJson.version],
  ['marketplace.json plugins[0]', mktEntry.version],
].filter(([, v]) => v !== undefined)
record(
  copies.length === 0 ? 'PASS' : 'FAIL',
  'one version source (plugin.json)',
  copies.length === 0 ? `plugin=${version}` : `copies in ${copies.map(([f, v]) => `${f}=${v}`).join(', ')}`
)

record(
  mktEntry.name === 'phiwebs' && mktEntry.source === `./${PLUGIN_DIR}` ? 'PASS' : 'FAIL',
  'the marketplace points at the plugin folder',
  `${mktEntry.name} → ${mktEntry.source}`
)
// The plugin folder is installed alone, so it carries its own copy of these.
const sameText = (f) =>
  existsSync(join(pluginRoot, f)) &&
  readFileSync(join(pluginRoot, f), 'utf8').replace(/\r\n/g, '\n') ===
    readFileSync(join(repoRoot, f), 'utf8').replace(/\r\n/g, '\n')
const differs = ['LICENSE', 'NOTICE'].filter((f) => !sameText(f))
record(differs.length === 0 ? 'PASS' : 'FAIL', 'the plugin folder has the root LICENSE and NOTICE', differs.join(', '))

if (!existsSync(zipPath)) {
  record('FAIL', 'zip exists', `${zipPath} — run \`node scripts/pack.mjs\` first`)
  summarize()
}

const buf = readFileSync(zipPath)
record(
  buf.length < 50 * 1024 * 1024 ? 'PASS' : 'FAIL',
  'zip size < 50 MB (Claude upload limit)',
  `${(buf.length / 1024 / 1024).toFixed(2)} MB`
)
record(zipPath.endsWith('.zip') ? 'PASS' : 'FAIL', 'extension is .zip (#40414)')

let entries
try {
  entries = readZipEntries(buf)
  record('PASS', 'zip is a valid archive', `${entries.length} entries`)
} catch (e) {
  record('FAIL', 'zip is a valid archive', e.message)
  summarize()
}

const names = new Set(entries.map((e) => e.name))
const REQUIRED = ['.claude-plugin/plugin.json', '.mcp.json', 'README.md', 'CONNECTORS.md', 'LICENSE', 'NOTICE']
for (const r of REQUIRED) {
  record(names.has(r) ? 'PASS' : 'FAIL', `contains ${r}`)
}
const built = [...names].filter((n) => n.startsWith('dist/') || n.startsWith('tools/'))
record(built.length === 0 ? 'PASS' : 'FAIL', 'ships no built code (no dist/, no tools/)', built.slice(0, 5).join(', '))

const skillCount = [...names].filter((n) => n.startsWith('skills/') && n.endsWith('SKILL.md')).length
const agentCount = [...names].filter((n) => n.startsWith('agents/') && n.endsWith('.md')).length
record(skillCount >= 3 ? 'PASS' : 'WARN', 'skills present', `${skillCount} SKILL.md`)
const skillVersions = entries
  .filter((e) => e.name.startsWith('skills/') && e.name.endsWith('SKILL.md'))
  .filter((e) => /^version:/m.test(/^---\r?\n([\s\S]*?)\r?\n---/.exec(e.data.toString('utf8'))?.[1] ?? ''))
  .map((e) => e.name)
record(skillVersions.length === 0 ? 'PASS' : 'FAIL', 'no skill keeps its own version', skillVersions.join(', '))
record(agentCount >= 1 ? 'PASS' : 'WARN', 'agents present', `${agentCount} .md`)

// ─── The two servers ──────────────────────────────────────────────────────────

let servers = {}
try {
  servers = JSON.parse(entries.find((e) => e.name === '.mcp.json').data.toString('utf8')).mcpServers ?? {}
} catch (e) {
  record('FAIL', '.mcp.json parses', e.message)
}
const serverNames = Object.keys(servers).sort()
record(
  serverNames.join(',') === [LOCAL_SERVER, REMOTE_SERVER].sort().join(',') ? 'PASS' : 'FAIL',
  'two servers registered',
  serverNames.join(', ')
)
const local = servers[LOCAL_SERVER] ?? {}
const localArgs = local.args ?? []
record(
  local.type === 'stdio' &&
    local.command === 'npx' &&
    localArgs.includes('-y') &&
    localArgs.some((a) => /^@pwfabric\/cli@\d+\.\d+\.\d+$/.test(a)) &&
    localArgs.slice(localArgs.indexOf('mcp')).join(' ') === 'mcp'
    ? 'PASS'
    : 'FAIL',
  `${LOCAL_SERVER}: npx -y @pwfabric/cli@<exact x.y.z> mcp (stdio)`,
  `${local.type} ${local.command} ${localArgs.join(' ')}`
)
const remote = servers[REMOTE_SERVER] ?? {}
record(
  remote.type === 'http' && remote.url === REMOTE_URL ? 'PASS' : 'FAIL',
  `${REMOTE_SERVER}: ${REMOTE_URL} (http)`,
  `${remote.type} ${remote.url}`
)

// ─── Tool references in skills, agents and docs ─────────────────────────────

const docs = entries.filter(
  (e) => /^(skills|agents|commands)\/.+\.md$/.test(e.name) || ['README.md', 'CONNECTORS.md'].includes(e.name)
)
const unknownServer = new Set()
const retired = new Set()
for (const e of docs) {
  const text = e.data.toString('utf8')
  for (const m of text.matchAll(/mcp__plugin_phiwebs_([A-Za-z0-9-]+)__/g)) {
    if (!servers[m[1]]) unknownServer.add(`${e.name}: ${m[1]}`)
  }
  for (const r of RETIRED) {
    if (text.includes(r)) retired.add(`${e.name}: ${r}`)
  }
}
record(unknownServer.size === 0 ? 'PASS' : 'FAIL', 'every named tool belongs to a registered server', [...unknownServer].join('; '))
record(retired.size === 0 ? 'PASS' : 'FAIL', 'no retired tool is named', [...retired].join('; '))

// ─── What Claude's plugin directory accepts ─────────────────────────────────

// Skills and commands may pre-approve only plain file reading.
const PLAIN_TOOLS = ['Read', 'Grep', 'Glob', 'LS']
// The plugin.json fields in use; the directory refuses fields it does not know.
const MANIFEST_FIELDS = [
  'name', 'displayName', 'version', 'description', 'author', 'homepage', 'repository', 'license', 'keywords',
  'documentationUrl', 'supportUrl', 'privacyPolicyUrl', 'termsOfServiceUrl', 'icon', 'mcpServers',
]
const manifest = JSON.parse(entries.find((e) => e.name === '.claude-plugin/plugin.json').data.toString('utf8'))
const extraFields = Object.keys(manifest).filter((k) => !MANIFEST_FIELDS.includes(k))
record(extraFields.length === 0 ? 'PASS' : 'FAIL', 'plugin.json has only listed fields', extraFields.join(', '))
const preApproved = new Set()
const untidy = new Set()
for (const e of entries.filter((e) => /^(skills|agents|commands)\/.+\.md$/.test(e.name))) {
  const front = /^---\r?\n([\s\S]*?)\r?\n---/.exec(e.data.toString('utf8'))?.[1] ?? ''
  const lines = front.split(/\r?\n/)
  if (!/^agents\//.test(e.name)) {
    const at = lines.findIndex((l) => /^allowed-?tools:/i.test(l))
    if (at >= 0) {
      const next = lines.findIndex((l, i) => i > at && /^\S/.test(l) && !l.startsWith('-'))
      const value = lines.slice(at, next < 0 ? undefined : next).join('\n').replace(/^[^:]+:/, '')
      for (const t of value.split(/[\s,[\]'"]+/).filter((t) => t && t !== '-')) {
        if (!PLAIN_TOOLS.includes(t)) preApproved.add(`${e.name}: ${t}`)
      }
    }
  }
  // Plain lines only: no tabs, no trailing spaces, a [list] on one line.
  if (!front || lines.some((l) => /\t| $/.test(l) || /^\s*[[\]]/.test(l))) untidy.add(e.name)
}
record(preApproved.size === 0 ? 'PASS' : 'FAIL', 'skills pre-approve only Read, Grep, Glob, LS', [...preApproved].join('; '))
record(untidy.size === 0 ? 'PASS' : 'FAIL', 'front matter is plain lines', [...untidy].join(', '))
// An exclamation mark before a backtick marks a command that runs when a skill
// loads. The plugin has none, so the pair is not written for anything else.
const marks = entries.filter((e) => /^(skills|agents|commands)\/.+\.md$/.test(e.name) && e.data.toString('utf8').includes('!`'))
record(marks.length === 0 ? 'PASS' : 'FAIL', 'no skill runs a command when it loads', marks.map((e) => e.name).join(', '))
// The directory reads an address in a skill as a place data is sent to, so a
// skill writes no made-up one.
const samples = entries.filter((e) => /^(skills|agents|commands)\/.+\.md$/.test(e.name) && /https?:\/\/[\w.-]*example\.(com|org|net)/i.test(e.data.toString('utf8')))
record(samples.length === 0 ? 'PASS' : 'FAIL', 'no sample address in a skill or agent', samples.map((e) => e.name).join(', '))
// "pass" before a backtick, a dollar sign or a quote reads as the pass password
// manager being asked for a secret. Write "set" or "give".
const passes = entries.filter((e) => /\.md$/.test(e.name) && /\bpass\s+[`$"']/.test(e.data.toString('utf8')))
record(passes.length === 0 ? 'PASS' : 'FAIL', 'no text reads as a call to the pass password manager', passes.map((e) => e.name).join(', '))

// ─── Copy rules: words the plugin's text never uses ─────────────────────────

const BANNED = [/free plan/i, /lifetime/i, /unlimited/i, /open[- ]source/i, /risk-free/i, /\bstudio\b/i, /\bcredits?\b/i]
const worded = entries.filter((e) => /\.(md|json)$/.test(e.name) && !/^(LICENSE|NOTICE)$/.test(e.name))
const banned = new Set()
for (const e of worded) {
  const text = e.data.toString('utf8')
  for (const re of BANNED) if (re.test(text)) banned.add(`${e.name}: ${re.source}`)
}
record(banned.size === 0 ? 'PASS' : 'FAIL', 'no banned copy (plans, studio, credits)', [...banned].join('; '))

// ─── One engine version: every @pwfabric/cli@X.Y.Z matches .mcp.json ────────

const pinned = /^@pwfabric\/cli@(.+)$/.exec(localArgs.find((a) => a.startsWith('@pwfabric/cli@')) ?? '')?.[1]
const BINARY = /\.(png|jpe?g|gif|ico|webp|zip|pwpack|woff2?)$/i
let tracked = []
try {
  tracked = execFileSync('git', ['ls-files'], { cwd: repoRoot, encoding: 'utf8' }).split(/\r?\n/).filter(Boolean)
} catch (e) {
  record('FAIL', 'list tracked files (git ls-files)', e.message)
}
const stray = []
for (const f of tracked.filter((f) => !BINARY.test(f))) {
  let text
  try {
    text = readFileSync(join(repoRoot, f), 'utf8')
  } catch {
    continue
  }
  for (const m of text.matchAll(/@pwfabric\/cli@(\d+\.\d+\.\d+(?:-[0-9A-Za-z]+(?:\.[0-9A-Za-z]+)*)?)/g)) {
    if (m[1] !== pinned) stray.push(`${f}: ${m[1]}`)
  }
}
record(
  pinned && stray.length === 0 ? 'PASS' : 'FAIL',
  `every @pwfabric/cli@<version> is the .mcp.json one (${pinned ?? '?'})`,
  stray.length ? stray.join('; ') : `${tracked.length} tracked files`
)

// ─── The local server, from a node_modules-less extraction ──────────────────

if (runServer) {
  const tmp = mkdtempSync(join(tmpdir(), 'phiwebs-verify-'))
  for (const e of entries) {
    const dest = join(tmp, e.name)
    mkdirSync(dirname(dest), { recursive: true })
    writeFileSync(dest, e.data)
  }
  record('PASS', 'extracted to node_modules-less temp', tmp)
  // PWF_MCP_COMMAND / PWF_MCP_ARGS (space-separated) start another server than .mcp.json's,
  // e.g. a local CLI build: PWF_MCP_COMMAND=node PWF_MCP_ARGS="C:/path/to/bin.js mcp"
  const override = process.env.PWF_MCP_COMMAND
    ? { command: process.env.PWF_MCP_COMMAND, args: (process.env.PWF_MCP_ARGS ?? '').split(/\s+/).filter(Boolean) }
    : local
  if (override !== local) record('PASS', `${LOCAL_SERVER}: server command overridden`, `${override.command} ${override.args.join(' ')}`)
  await exerciseLocalServer(override, tmp)
} else {
  console.log('  · local server not started (pass --server; npx fetches @pwfabric/cli from npm)')
}

summarize()

function summarize() {
  const fails = results.filter((r) => r.status === 'FAIL').length
  const warns = results.filter((r) => r.status === 'WARN').length
  console.log(`\n${fails === 0 ? 'PASS' : 'FAIL'} — ${results.length} checks, ${fails} failed, ${warns} warnings\n`)
  process.exit(fails === 0 ? 0 : 1)
}
