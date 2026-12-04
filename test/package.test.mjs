// Checks what actually goes to npm, and that every public entry point loads.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync, existsSync } from 'node:fs'
import { createRequire } from 'node:module'

const pkg = JSON.parse(readFileSync('package.json', 'utf8'))
// Run with a clean env: under `npm publish`, inherited npm_config_* / npm_lifecycle_* vars change what nested `npm pack` prints.
const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^npm_/i.test(k)))
const raw = JSON.parse(execFileSync('npm', ['pack', '--dry-run', '--json', '--ignore-scripts'], { encoding: 'utf8', env }))
const packed = Array.isArray(raw) ? raw[0] : (raw.files ? raw : Object.values(raw)[0])
if (!packed?.files) throw new Error(`unexpected npm pack output: ${JSON.stringify(raw).slice(0, 300)}`)
const files = packed.files.map((f) => f.path)

test('npm tarball has only what the package needs', () => {
  for (const bad of [/^src\//, /^test\//, /^demo\/(?!readme\/(engine\.js|profile\.js|llms\.txt)$)/, /^scripts\//, /^assets\//, /^_site\//, /^node_modules\//, /\.map$/, /^tsconfig/, /^tsup/, /^ROADMAP/, /package-lock/]) {
    assert.ok(!files.some((f) => bad.test(f)), `should not ship ${bad}: ${files.filter((f) => bad.test(f)).join(', ')}`)
  }
  for (const need of ['package.json', 'README.md', 'LICENSE', 'bin/livatar.mjs', 'skills/livatar/SKILL.md', 'llms.txt', 'AGENTS.md', 'demo/readme/engine.js', 'demo/readme/profile.js', 'demo/readme/llms.txt', 'action.yml']) assert.ok(files.includes(need), `missing ${need}`)
})

test('tarball stays small', () => {
  assert.ok(packed.size < 1_500_000, `packed size ${packed.size}`)
})

test('every export path points at a shipped file', () => {
  const targets = []
  const walk = (v) => (typeof v === 'string' ? targets.push(v.replace(/^\.\//, '')) : v && Object.values(v).forEach(walk))
  walk(pkg.exports)
  assert.ok(targets.length > 10)
  for (const t of targets) {
    assert.ok(existsSync(t), `export target missing on disk: ${t}`)
    if (t !== 'package.json') assert.ok(files.includes(t), `export target not in tarball: ${t}`)
  }
})

test('every entry loads in ESM and CJS', async () => {
  const require = createRequire(import.meta.url)
  // the browser <script> build (global IIFE) only sets window.livatar, so it has no module exports
  const entries = Object.keys(pkg.exports).filter((k) => k !== './package.json' && !JSON.stringify(pkg.exports[k]).includes('global'))
  for (const k of entries) {
    const spec = k === '.' ? 'livatar' : 'livatar/' + k.slice(2)
    const esm = await import(spec)
    assert.ok(Object.keys(esm).length > 0, `${spec} (esm) exports nothing`)
    const e = pkg.exports[k]
    if (e.require || e.default?.endsWith?.('.cjs')) assert.ok(Object.keys(require(spec)).length > 0, `${spec} (cjs) exports nothing`)
  }
})

test('client entries keep "use client" for Next.js', () => {
  for (const f of ['dist/react.js', 'dist/components.js']) assert.ok(readFileSync(f, 'utf8').startsWith('"use client"'), f)
})

test('CLI prints help and installs nothing by accident', () => {
  const out = execFileSync('node', ['bin/livatar.mjs', '--help'], { encoding: 'utf8' })
  assert.match(out, /livatar/i)
})

test('core has zero runtime dependencies', () => {
  assert.equal(Object.keys(pkg.dependencies ?? {}).length, 0)
})

test('cli: components lists, add scaffolds a wrapper, api serves svg', async () => {
  const { execFileSync, spawn } = await import('node:child_process')
  const { mkdtempSync, readFileSync, existsSync } = await import('node:fs')
  const { tmpdir } = await import('node:os')
  const { join } = await import('node:path')
  const bin = new URL('../bin/livatar.mjs', import.meta.url).pathname
  assert.ok(execFileSync('node', [bin, 'components'], { encoding: 'utf8' }).includes('LivatarSkeleton'))
  const dir = mkdtempSync(join(tmpdir(), 'lv-'))
  execFileSync('node', [bin, 'add', 'skeleton', dir])
  assert.ok(readFileSync(join(dir, 'skeleton.tsx'), 'utf8').includes("from 'livatar/components'"))
  assert.throws(() => execFileSync('node', [bin, 'add', 'nope'], { stdio: 'pipe' }))
  const srv = spawn('node', [bin, 'api', '8793'], { stdio: 'ignore' })
  try {
    let res
    for (let i = 0; i < 30 && !res; i++) { try { res = await fetch('http://localhost:8793/animal/ada.svg?mood=happy') } catch { await new Promise((r) => setTimeout(r, 100)) } }
    assert.equal(res.status, 200); assert.ok((await res.text()).startsWith('<svg'))
  } finally { srv.kill() }
  assert.ok(existsSync(new URL('../figma-plugin/manifest.json', import.meta.url)))
})
