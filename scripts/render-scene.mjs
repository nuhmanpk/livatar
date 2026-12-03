#!/usr/bin/env node
// Render README art from a JSON file, without the npm package: used by the GitHub Action recipe
// the README studio hands out (it checks out this repo, builds it, then runs this script).
//
//   node scripts/render-scene.mjs <file.json> [out-dir]
//
// The JSON is either a scene from the studio's "Scene studio" tab   → <out-dir>/livatar-scene.svg
//   { "cast": [...], "beats": [...], ... }   (optional "file": "my-name.svg")
// or a profile kit from the "Profile README kit" tab                → one SVG per card + README.livatar.md
//   { "kit": { "login": "you", "cards": { "header": true, ... }, ...settings } }
// Profile data is fetched fresh from GitHub; set GITHUB_TOKEN for a higher rate limit.
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { renderScene } from '../demo/readme/engine.js'
import { CARDS, TEMPLATES, fetchProfile, profileReadme } from '../demo/readme/profile.js'

const [file, outDir = 'assets'] = process.argv.slice(2)
if (!file) {
  console.error('usage: node scripts/render-scene.mjs <scene-or-kit.json> [out-dir]')
  process.exit(1)
}
const input = JSON.parse(await readFile(file, 'utf8'))
await mkdir(outDir, { recursive: true })

if (input.kit) {
  const st = input.kit
  if (!st.login) throw new Error('kit.login is required')
  const data = await fetchProfile(st.login, process.env.GITHUB_TOKEN)
  const list = (s) => String(s || '').split(',').map((x) => x.trim()).filter(Boolean)
  const o = {
    style: st.style ?? 'memoji', mood: st.mood ?? 'happy', options: st.kind ? { [st.kindKey || 'kind']: st.kind } : undefined, repoStyle: st.repoStyle ?? 'animal',
    theme: st.theme ?? 'auto', accent: st.accent ?? '#7f5af0', width: +(st.width ?? 840), half: st.half ?? true,
    greeting: st.greeting ?? '', roles: list(st.roles ?? 'Developer'), socialsLine: st.socialsLine ?? '', extraSocials: list(st.extra).map((i) => ({ icon: i.toLowerCase(), text: i })),
    repoCount: +(st.repoCount ?? 4), langCount: +(st.langCount ?? 6), includeForks: !!st.forks, langIcons: st.langIcons ?? true, hideRepos: list(st.hide),
  }
  const p = { ...data, bio: st.bio ?? data.bio }
  const charP = st.seed ? { ...p, login: st.seed } : p
  const cards = st.cards ?? Object.fromEntries((TEMPLATES[st.template ?? 'Classic']?.cards ?? []).map((k) => [k, true]))
  const order = st.order ?? TEMPLATES[st.template]?.cards ?? Object.keys(CARDS)
  for (const [k, c] of Object.entries(CARDS)) {
    if (!cards[k]) continue
    await writeFile(`${outDir}/${c.file}`, c.render(charP, o))
    console.log(`wrote ${outDir}/${c.file}`)
  }
  await writeFile(`${outDir}/README.livatar.md`, profileReadme(p, o, cards, outDir, order))
  console.log(`wrote ${outDir}/README.livatar.md`)
} else {
  const name = input.file || 'livatar-scene.svg'
  await writeFile(`${outDir}/${name}`, renderScene(input))
  console.log(`wrote ${outDir}/${name}`)
}
