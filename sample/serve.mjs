// A static file server with no dependencies: serves this folder.
//   node serve.mjs [--port <n>]      default port 4173
import { createServer } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { extname, join, normalize, sep } from 'node:path'

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
}

const root = import.meta.dirname
const flag = process.argv.indexOf('--port')
const port = flag > -1 ? Number(process.argv[flag + 1]) : 4173
if (!Number.isInteger(port) || port < 0 || port > 65535) {
  console.error('serve: --port needs a number between 0 and 65535')
  process.exit(1)
}

// Dot folders (.git, .crew) and node_modules sit inside this folder in a lane setup and must never be served.
const hidden = (parts) => parts.some((p) => p.startsWith('.') || p === 'node_modules')

async function find(urlPath) {
  let decoded
  try {
    decoded = decodeURIComponent(urlPath)
  } catch {
    return null
  }
  const parts = normalize(decoded).split(sep).filter(Boolean)
  if (parts.includes('..') || hidden(parts)) return null
  let file = join(root, ...parts)
  const info = await stat(file).catch(() => null)
  if (info?.isDirectory()) file = join(file, 'index.html')
  return file
}

const server = createServer(async (req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD' }).end()
    return
  }
  const file = await find(new URL(req.url, 'http://localhost').pathname)
  const body = file ? await readFile(file).catch(() => null) : null
  if (!body) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Not found\n')
    return
  }
  res.writeHead(200, {
    'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream',
    // The crew shoots the same page minutes apart; a cached copy would show a stale "before".
    'Cache-Control': 'no-store',
  })
  res.end(req.method === 'HEAD' ? undefined : body)
})

server.listen(port, '127.0.0.1', () => {
  console.log(`Hollow Lane Bakery is listening on http://localhost:${server.address().port}/`)
})
