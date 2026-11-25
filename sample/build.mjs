// The sample's "check": fails when index.html points at a local file that does not exist.
//   node build.mjs
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const root = import.meta.dirname
const html = readFileSync(join(root, 'index.html'), 'utf8')

const isLocal = (ref) => ref !== '' && !ref.startsWith('#') && !/^([a-z][a-z0-9+.-]*:|\/\/)/i.test(ref)

const refs = [...html.matchAll(/\s(?:href|src)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)]
  .map((m) => (m[1] ?? m[2]).trim())
  .filter(isLocal)

const missing = refs.filter((ref) => {
  const path = decodeURIComponent(ref.split(/[?#]/)[0])
  return !existsSync(join(root, path === '/' ? 'index.html' : path))
})

if (missing.length) {
  for (const ref of missing) console.error(`build: index.html refers to ${ref}, which does not exist`)
  process.exit(1)
}
console.log('build ok')
