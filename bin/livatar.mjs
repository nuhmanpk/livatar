#!/usr/bin/env node
// livatar CLI — render avatars to SVG from the terminal.
//   npx livatar ada --style animal --mood happy --size 128 > ada.svg
//   npx livatar --code lvAQQBAG51aG1hbnBr -o me.svg
//   npx livatar ada --style buddy --opt hair=afro --encode     # print a code
//   npx livatar --random --style animal                       # random avatar
//   npx livatar --list                                        # styles, options, moods, palettes
//   npx livatar api [port]                                    # run your own avatar API (http://localhost:8787/animal/ada.svg)
//   npx livatar components                                    # list the React components
//   npx livatar add skeleton [dir]                            # scaffold an editable wrapper (default components/livatar)
//   npx livatar skill [dir]                                   # install the AI agent skill (default .claude/skills/livatar)
//   npx livatar readme <user|kit.json> [--cards a,b] [--set card.opt=v] [--out assets]   # GitHub profile README cards
//   npx livatar scene <preset|scene.json> [--out assets]      # README scene
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { MOODS, encode, palettes, randomConfig, render, styles } from '../dist/index.js'

const argv = process.argv.slice(2)

// `livatar skill [dir]`: drop the agent skill where Claude Code (and similar agents) look for it
if (argv[0] === 'skill') {
  const dir = argv[1] ?? join('.claude', 'skills', 'livatar')
  mkdirSync(dir, { recursive: true })
  copyFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'skills', 'livatar', 'SKILL.md'), join(dir, 'SKILL.md'))
  console.log(`livatar skill → ${join(dir, 'SKILL.md')}\nYour coding agent now knows livatar. Docs for any agent: https://nuhmanpk.github.io/livatar/llms-full.txt`)
  process.exit(0)
}

// `livatar readme …` / `livatar scene …`: GitHub README cards and scenes, rendered locally (agents can run this)
if (argv[0] === 'readme' || argv[0] === 'scene') {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..')
  const { readFileSync, existsSync } = await import('node:fs')
  const opts = { _: [] }
  for (let i = 1; i < argv.length; i++) {
    const a = argv[i]
    if (!a.startsWith('--')) { opts._.push(a); continue }
    const [k, v] = a.slice(2).split('=')
    const val = v ?? (argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true)
    if (k === 'set') (opts.set ??= []).push(val); else opts[k] = val
  }
  const out = opts.out || opts.o || 'assets'
  const P = await import(join(root, 'demo/readme/profile.js'))
  const E = await import(join(root, 'demo/readme/engine.js'))
  if (opts.list) {
    if (argv[0] === 'scene') { console.log(Object.entries(E.PRESET_GROUPS).map(([g, ks]) => `${g}:\n  ${ks.join('\n  ')}`).join('\n')); process.exit(0) }
    console.log('cards:'); for (const [k, c] of Object.entries(P.CARDS)) console.log(`  ${k.padEnd(13)} ${c.desc}\n${(P.CARD_OPTIONS[k] ?? []).map(([o, l, t, ch, d]) => `      ${k}.${o} = ${ch ? ch.join('|') : t === 'check' ? 'true|false' : t}  (default ${JSON.stringify(d)})  ${l}`).join('\n')}`)
    console.log('\ntemplates:\n' + Object.entries(P.TEMPLATES).map(([k, t]) => `  ${k.padEnd(15)} ${t.cards.join(', ')}`).join('\n'))
    console.log(`\nstats numbers: ${P.STAT_KEYS.join(', ')}\nbadges: ${P.BADGE_LIST.map((b) => b.id).join(', ')}`)
    process.exit(0)
  }
  mkdirSync(out, { recursive: true })
  const written = []
  const save = (name, text) => { writeFileSync(join(out, name), text); written.push(join(out, name)); console.log(`wrote ${join(out, name)}`) }
  if (argv[0] === 'scene') {
    const src = opts._[0]
    let scene = src && existsSync(src) ? JSON.parse(readFileSync(src, 'utf8')) : E.PRESETS[opts.preset || src || 'Meet the team']
    if (!scene) { console.error(`livatar scene: no file or preset "${src}". List presets: npx livatar scene --list`); process.exit(1) }
    if (opts.theme) scene = { ...scene, theme: opts.theme }
    if (opts['no-credit']) scene = { ...scene, credit: false }
    save(opts.file || 'livatar-scene.svg', E.renderScene(scene))
  } else {
    const src = opts._[0]
    let st = src && existsSync(src) ? (JSON.parse(readFileSync(src, 'utf8')).kit ?? {}) : { login: src }
    for (const k of ['style', 'mood', 'theme', 'accent', 'width', 'roles', 'greeting', 'bio', 'seed', 'template', 'extra']) if (opts[k] != null && opts[k] !== true) st[k] = k === 'width' ? +opts[k] : opts[k]
    if (opts['no-credit']) st.credit = false
    if (opts.headings) st.headings = true
    const tpl = P.TEMPLATES[st.template] ?? P.TEMPLATES.Classic
    const list = opts.cards ? String(opts.cards).split(',').map((x) => x.trim()) : st.cards ? Object.keys(st.cards).filter((k) => st.cards[k]) : tpl.cards
    st.cards = Object.fromEntries(list.map((k) => [k, true])); st.order = list
    st.co ??= {}
    for (const kv of opts.set ?? []) { const m = String(kv).match(/^(\w+)\.(\w+)=(.*)$/); if (m) (st.co[m[1]] ??= {})[m[2]] = m[3] === 'true' ? true : m[3] === 'false' ? false : m[3] }
    let data
    if (opts.demo || !st.login) data = P.DEMO
    else {
      let token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN
      if (!token) { try { token = (await import('node:child_process')).execSync('gh auth token', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim() } catch {} }
      data = await P.fetchProfile(String(st.login), token)
    }
    const o = P.kitOptions(st)
    const p = { ...data, bio: st.bio ?? data.bio }
    const charP = st.seed ? { ...p, login: st.seed } : p
    for (const k of list) { if (!P.CARDS[k]) { console.error(`unknown card "${k}" (npx livatar readme --list)`); continue } save(P.CARDS[k].file, P.CARDS[k].render(charP, o)) }
    save('README.livatar.md', P.profileReadme(p, o, st.cards, out.replace(/^\.\//, ''), list))
  }
  // a page that shows every file on GitHub light and dark, side by side
  const svgs = written.filter((f) => f.endsWith('.svg'))
  const tile = (f, dark) => `<img src="${f.split(/[\\/]/).pop()}" style="width:100%;display:block;margin:0 0 14px">`
  save('livatar-preview.html', `<!doctype html><meta charset="utf-8"><title>livatar preview</title><style>body{margin:0;display:grid;grid-template-columns:1fr 1fr;font:14px system-ui}section{padding:20px}.l{background:#fff}.d{background:#0d1117;color:#f0f6fc}</style><section class="l"><h3>GitHub light</h3>${svgs.map((f) => tile(f)).join('')}</section><section class="d"><h3>GitHub dark</h3>${svgs.map((f) => tile(f, 1)).join('')}</section>`)
  // optional PNG snapshots (first frame), handy for agents that read images: needs @resvg/resvg-js
  if (opts.png) {
    try {
      const { Resvg } = await import('@resvg/resvg-js')
      for (const f of svgs) {
        const svg = readFileSync(f, 'utf8')
        writeFileSync(f.replace(/\.svg$/, '.png'), new Resvg(svg, { fitTo: { mode: 'width', value: 1200 }, font: { loadSystemFonts: true } }).render().asPng())
        console.log(`wrote ${f.replace(/\.svg$/, '.png')}`)
      }
    } catch { console.error('--png needs @resvg/resvg-js: npm i -D @resvg/resvg-js (or open livatar-preview.html in a browser)') }
  }
  process.exit(0)
}

// `livatar api [port]`: a zero-config avatar API on Node (same URLs as livatar/server)
if (argv[0] === 'api') {
  const { avatarHandler } = await import('../dist/server.js')
  const { createServer } = await import('node:http')
  const port = Number(argv[1] ?? process.env.PORT ?? 8787)
  const handle = avatarHandler()
  createServer(async (req, res) => {
    const r = handle(new Request(`http://localhost:${port}${req.url}`, { method: req.method }))
    res.writeHead(r.status, Object.fromEntries(r.headers))
    res.end(Buffer.from(await r.arrayBuffer()))
  }).listen(port, () => console.log(`livatar api → http://localhost:${port}/animal/ada.svg?mood=happy&size=128\n  /<style>/<seed>.svg?mood=&size=&palette=&<option>=   or   /<livatar code>.svg\n  Deploy anywhere with: export default { fetch: avatarHandler() }  (livatar/server)`))
  await new Promise(() => {})
}

// `livatar components` / `livatar add <name> [dir]`: shadcn-style scaffolding for the React components
if (argv[0] === 'components' || argv[0] === 'add') {
  const C = await import('../dist/components.js')
  const names = Object.keys(C).filter((k) => /^Livatar[A-Z]/.test(k))
  const short = (n) => n.replace(/^Livatar/, '').toLowerCase()
  if (argv[0] === 'components') { console.log(names.map((n) => `${short(n).padEnd(18)} ${n}`).join('\n')); process.exit(0) }
  const want = (argv[1] ?? '').toLowerCase().replace(/^livatar/, '').replace(/[-_ ]/g, '')
  const name = names.find((n) => short(n) === want)
  if (!name) { console.error(`livatar add: unknown component "${argv[1] ?? ''}". Run: npx livatar components`); process.exit(1) }
  const dir = argv[2] ?? join('components', 'livatar')
  mkdirSync(dir, { recursive: true })
  const file = join(dir, `${short(name)}.tsx`)
  writeFileSync(file, `'use client'
// Scaffolded by \`npx livatar add ${short(name)}\`. This file is yours: set project defaults here.
import { ${name} as Base } from 'livatar/components'
import type { ComponentProps } from 'react'

export type ${name.replace('Livatar', '')}Props = ComponentProps<typeof Base>

export function ${name.replace('Livatar', '')}(props: ${name.replace('Livatar', '')}Props) {
  return <Base {...props} />
}
`)
  console.log(`livatar add → ${file}\nImport it from your own components. Docs: https://nuhmanpk.github.io/livatar/components/#${short(name)}`)
  process.exit(0)
}
const flags = {}
const pos = []
for (let i = 0; i < argv.length; i++) {
  const a = argv[i]
  if (!a.startsWith('-')) pos.push(a)
  else {
    const [k, inline] = a.replace(/^--?/, '').split('=')
    const key = { s: 'style', m: 'mood', o: 'out', h: 'help' }[k] ?? k
    const bool = ['encode', 'random', 'list', 'help', 'flip', 'gradient', 'border', 'json'].includes(key)
    const v = inline ?? (bool ? true : argv[++i])
    if (key === 'opt') (flags.opt ??= []).push(v)
    else flags[key] = v
  }
}

if (flags.help) {
  console.log(`livatar [seed] [options]

  -s, --style <name>     ${Object.keys(styles).join(' | ')}
  -m, --mood <mood>      ${MOODS.join(' | ')}
      --size <px>        width/height (default: fluid 100%)
      --shape <shape>    circle | rounded | square
      --radius <0-50>    corner radius
      --palette <name>   ${Object.keys(palettes).join(' | ')}
      --background <c>   a color, or "none"
      --flip --gradient --border
      --opt key=value    style option (repeatable), e.g. --opt species=owl
      --code <code>      render a livatar code
      --random           random seed and options
      --encode           print the livatar code instead of SVG
      --json             print the config as JSON
  -o, --out <file>       write to a file instead of stdout
      --list             list styles, their options, moods, and palettes

livatar skill [dir]      install the AI coding agent skill (default .claude/skills/livatar)
livatar readme <user|kit.json> [--template T] [--cards a,b] [--set card.opt=v] [--style s] [--mood m]
               [--theme auto|light|dark] [--accent #hex] [--width 840] [--headings] [--no-credit] [--demo] [--png] [--out assets]
                         render GitHub profile README cards + README.livatar.md (--list: cards, options, templates)
livatar scene <preset|scene.json> [--theme t] [--out assets]   render a README scene (--list: presets)
livatar api [port]       run your own avatar API (default 8787)
livatar components       list the React components
livatar add <name> [dir] scaffold an editable wrapper (default components/livatar)`)
  process.exit(0)
}

if (flags.list) {
  for (const [name, s] of Object.entries(styles)) {
    console.log(`\n${name}`)
    for (const [k, v] of Object.entries(s.variants ?? {})) console.log(`  ${k}: ${v.join(', ')}`)
  }
  console.log(`\nmoods: ${MOODS.join(', ')}\npalettes: ${Object.keys(palettes).join(', ')}`)
  process.exit(0)
}

const parse = (v) => (v === 'true' ? true : v === 'false' ? false : /^-?\d+(\.\d+)?$/.test(v) ? Number(v) : v)
let cfg
try {
  cfg = flags.code
    ? flags.code
    : flags.random
      ? randomConfig(flags.style)
      : {
          style: flags.style ?? 'buddy',
          seed: pos[0] ?? 'livatar',
          mood: flags.mood,
          shape: flags.shape,
          radius: flags.radius != null ? Number(flags.radius) : undefined,
          palette: flags.palette,
          background: flags.background === 'none' ? false : flags.background,
          flip: flags.flip || undefined,
          gradient: flags.gradient || undefined,
          border: flags.border || undefined,
          options: Object.fromEntries((flags.opt ?? []).map((kv) => { const [k, ...v] = kv.split('='); return [k, parse(v.join('='))] })),
        }
  if (typeof cfg === 'object' && flags.mood) cfg.mood = flags.mood
  const out = flags.encode
    ? (typeof cfg === 'string' ? cfg : encode(cfg))
    : flags.json
      ? JSON.stringify(typeof cfg === 'string' ? (await import('../dist/index.js')).decode(cfg) : cfg, null, 2)
      : render(cfg, flags.size ? { size: Number(flags.size) } : {})
  if (flags.out) {
    writeFileSync(flags.out, out + '\n')
    console.error(`wrote ${flags.out}`)
  } else process.stdout.write(out + '\n')
} catch (e) {
  console.error(`livatar: ${e.message}`)
  process.exit(1)
}
