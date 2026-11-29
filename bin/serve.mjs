#!/usr/bin/env node
// A static file server with no dependencies, for a project that has no dev server of its own (a folder of HTML).
//   node serve.mjs [--port <n>] [--root <dir>]     serves <dir> (default: the folder it is started in), port 4173
// init points config.dev.command at it as "node {bin}/serve.mjs --port {port}"; the scripts start it inside each lane.
import { createServer } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { extname, join, normalize, resolve, sep } from 'node:path'

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
}

const flag = (name) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : undefined)
const root = resolve(flag('--root') ?? process.cwd())
const port = Number(flag('--port') ?? 4173)
if (!Number.isInteger(port) || port < 0 || port > 65535) {
  console.error('serve: --port needs a number between 0 and 65535')
  process.exit(1)
}

// Dot folders (.git, .crew) and node_modules sit inside a lane and must never be served.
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
  const file = join(root, ...parts)
  const info = await stat(file).catch(() => null)
  if (info?.isDirectory()) return join(file, 'index.html')
  // "/about" serves about.html, as most static hosts do
  return info || extname(file) ? file : `${file}.html`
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
    'Content-Type': TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream',
    // The crew shoots the same page minutes apart; a cached copy would show a stale "before".
    'Cache-Control': 'no-store',
  })
  res.end(req.method === 'HEAD' ? undefined : body)
})

server.listen(port, '127.0.0.1', () => {
  console.log(`serve: ${root} on http://localhost:${server.address().port}/`)
})
