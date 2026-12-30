import { createWriteStream, mkdirSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { join, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

// Packs the Claude plugin (plugins/claude) into dist/phiwebs-v<version>.zip:
// the plugin files, nothing else. The plugin ships no code of its own: both servers it registers
// in .mcp.json come from elsewhere (npm and a hosted endpoint).
// Cross-platform: uses pure-Node ZIP writer (no `zip` CLI dependency).

// ─── CRC-32 (required before any call site) ──────────────────────────────────

const CRC_TABLE = (() => {
  const t = new Uint32Array(256)
  for (let i = 0; i < 256; i++) {
    let c = i
    for (let j = 0; j < 8; j++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1)
    t[i] = c
  }
  return t
})()

function crc32(buf) {
  let crc = 0xffffffff
  for (let i = 0; i < buf.length; i++) {
    crc = CRC_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8)
  }
  return (crc ^ 0xffffffff) >>> 0
}

// ─── Minimal pure-Node ZIP writer ────────────────────────────────────────────
// Supports STORED (uncompressed) entries — sufficient for plugin archives.

async function writeZip(outputPath, entries) {
  const centralDir = []
  let offset = 0

  const ws = createWriteStream(outputPath)
  const writeChunk = (buf) =>
    new Promise((res) => {
      if (!ws.write(buf)) ws.once('drain', res)
      else res()
    })

  for (const { disk, archive } of entries) {
    const data = await readFile(disk)
    const nameBuffer = Buffer.from(archive, 'utf8')
    const crc = crc32(data)
    const size = data.length

    // Local file header (30 bytes + name)
    const lfh = Buffer.allocUnsafe(30 + nameBuffer.length)
    lfh.writeUInt32LE(0x04034b50, 0)        // signature
    lfh.writeUInt16LE(20, 4)                 // version needed
    lfh.writeUInt16LE(0, 6)                  // flags
    lfh.writeUInt16LE(0, 8)                  // compression: STORED
    lfh.writeUInt16LE(0, 10)                 // mod time
    lfh.writeUInt16LE(0, 12)                 // mod date
    lfh.writeUInt32LE(crc, 14)               // crc-32
    lfh.writeUInt32LE(size, 18)              // compressed size
    lfh.writeUInt32LE(size, 22)              // uncompressed size
    lfh.writeUInt16LE(nameBuffer.length, 26) // name length
    lfh.writeUInt16LE(0, 28)                 // extra length
    nameBuffer.copy(lfh, 30)

    // Central directory entry (46 bytes + name)
    const cde = Buffer.allocUnsafe(46 + nameBuffer.length)
    cde.writeUInt32LE(0x02014b50, 0)         // signature
    cde.writeUInt16LE(20, 4)                  // version made by
    cde.writeUInt16LE(20, 6)                  // version needed
    cde.writeUInt16LE(0, 8)                   // flags
    cde.writeUInt16LE(0, 10)                  // compression
    cde.writeUInt16LE(0, 12)                  // mod time
    cde.writeUInt16LE(0, 14)                  // mod date
    cde.writeUInt32LE(crc, 16)                // crc-32
    cde.writeUInt32LE(size, 20)               // compressed size
    cde.writeUInt32LE(size, 24)               // uncompressed size
    cde.writeUInt16LE(nameBuffer.length, 28)  // name length
    cde.writeUInt16LE(0, 30)                  // extra length
    cde.writeUInt16LE(0, 32)                  // comment length
    cde.writeUInt16LE(0, 34)                  // disk start
    cde.writeUInt16LE(0, 36)                  // int attr
    cde.writeUInt32LE(0, 38)                  // ext attr
    cde.writeUInt32LE(offset, 42)             // local header offset
    nameBuffer.copy(cde, 46)

    centralDir.push(cde)
    await writeChunk(lfh)
    await writeChunk(data)
    offset += lfh.length + data.length
  }

  // Write central directory
  const cdStart = offset
  for (const cde of centralDir) {
    await writeChunk(cde)
    offset += cde.length
  }
  const cdSize = offset - cdStart

  // End of central directory record (22 bytes)
  const eocd = Buffer.allocUnsafe(22)
  eocd.writeUInt32LE(0x06054b50, 0)      // signature
  eocd.writeUInt16LE(0, 4)               // disk number
  eocd.writeUInt16LE(0, 6)               // disk with central dir
  eocd.writeUInt16LE(entries.length, 8)  // entries on disk
  eocd.writeUInt16LE(entries.length, 10) // total entries
  eocd.writeUInt32LE(cdSize, 12)         // central dir size
  eocd.writeUInt32LE(cdStart, 16)        // central dir offset
  eocd.writeUInt16LE(0, 20)              // comment length
  await writeChunk(eocd)

  await new Promise((res) => ws.end(res))
}

// ─── File collection ──────────────────────────────────────────────────────────

const EXCLUDE_PATTERNS = ['.DS_Store']

function shouldExclude(filePath) {
  return EXCLUDE_PATTERNS.some((p) => filePath.endsWith(p))
}

function collectFiles(repoRoot, entryPath) {
  const disk = join(repoRoot, entryPath)
  const results = []
  try {
    const stat = statSync(disk)
    if (stat.isDirectory()) {
      for (const child of readdirSync(disk, { recursive: true })) {
        const childDisk = join(disk, child)
        if (statSync(childDisk).isFile()) {
          const archivePath = join(entryPath, child).split(sep).join('/')
          if (!shouldExclude(archivePath)) {
            results.push({ disk: childDisk, archive: archivePath })
          }
        }
      }
    } else if (stat.isFile()) {
      const archivePath = entryPath.split(sep).join('/')
      if (!shouldExclude(archivePath)) {
        results.push({ disk, archive: archivePath })
      }
    }
  } catch {
    // Skip missing optional entries (e.g. .mcp.json if absent)
  }
  return results
}

// ─── Main ─────────────────────────────────────────────────────────────────────

const repoRoot = join(fileURLToPath(import.meta.url), '..', '..')
const pluginRoot = join(repoRoot, 'plugins', 'claude')

const { version } = JSON.parse(readFileSync(join(pluginRoot, '.claude-plugin', 'plugin.json'), 'utf8'))
// Claude plugin upload (Desktop/Cowork "Upload a file" + org marketplaces) only
// accepts the `.zip` extension — `.plugin` is rejected ("Only .zip files are
// accepted", anthropics/claude-code#40414). Must be a valid zip, < 50 MB.
const out = join(repoRoot, `dist/phiwebs-v${version}.zip`)

const INCLUDE_PATHS = [
  '.claude-plugin',
  '.mcp.json',
  'assets',
  'agents',
  'skills',
  'commands',
  'README.md',
  'LICENSE',
  'NOTICE',
  'CONNECTORS.md',
]

mkdirSync(join(repoRoot, 'dist'), { recursive: true })
const files = INCLUDE_PATHS.flatMap((p) => collectFiles(pluginRoot, p))

await writeZip(out, files)
console.log(`Packed: ${out}  (${files.length} files)`)
