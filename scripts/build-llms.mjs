// Writes llms-full.txt at the repo root (served at <site>/llms-full.txt, shipped on npm).
import { readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
const r = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const { styles, MOODS, palettes, variantsOf } = await import('../dist/index.js')
const ref = Object.entries(styles).map(([n, st]) => `### ${n}\n` + Object.entries(variantsOf(st)).map(([k, v]) => `- ${k}: ${v.map(String).join(', ')}`).join('\n')).join('\n\n')
await writeFile(r('llms-full.txt'),
  (await readFile(r('llms.txt'), 'utf8')) +
  `\n\n## Generated reference (from the built package)\n\nMoods: ${MOODS.join(', ')}\nPalettes: ${Object.keys(palettes).join(', ')}\n\n${ref}\n\n## README\n\n` +
  stripHtml(await readFile(r('README.md'), 'utf8')))
// README studio reference for agents: every card, option, template, stat and badge (served at /readme/llms.txt)
{
  const P = await import('../demo/readme/profile.js')
  const E = await import('../demo/readme/engine.js')
  const kind = (t, ch) => (ch ? ch.join(' | ') : t === 'check' ? 'true | false' : t === 'mood' ? 'any mood' : t === 'style' ? 'any style' : 'text')
  const cards = Object.entries(P.CARDS).map(([k, c]) => [`### ${k} (${c.file})`, c.desc, ...(P.CARD_OPTIONS[k] ?? []).map(([o, l, t, ch, d]) => `- ${k}.${o}: ${kind(t, ch)} (default ${JSON.stringify(d)}). ${l}`)].join('\n')).join('\n\n')
  const styles = Object.keys(E.styles).join(', ')
  const lines = [
    '# livatar README studio: complete reference for agents', '',
    "> Animated SVG cards and scenes for GitHub READMEs (profile READMEs, project READMEs, org profiles), rendered by livatar's engine. All motion is CSS keyframes, so the files animate inside README <img> tags on GitHub, npm and docs sites. No JavaScript in the output. Render with the CLI or the GitHub Action; do not hand-write the SVG.", '',
    'Studio (visual editor, same engine): https://nuhmanpk.github.io/livatar/readme/',
    'Library docs: https://nuhmanpk.github.io/livatar/llms-full.txt · Source: https://github.com/nuhmanpk/livatar', '',
    '## Quick start', '',
    '```sh',
    'npx livatar readme <github-username> --template "Full profile" --out assets',
    '# → assets/livatar-*.svg (one per card), assets/README.livatar.md, assets/livatar-preview.html',
    '```', '',
    '1. Profile README: the repo must be named exactly like the username (`<user>/<user>`). GitHub shows its README.md on the profile.',
    '2. Commit `assets/` and paste `assets/README.livatar.md` into README.md (image paths are relative to the repo root: use `--out assets`).',
    '3. Open `assets/livatar-preview.html` to see every card on GitHub light and dark backgrounds. Agents that read images: `npm i -D @resvg/resvg-js` and add `--png` (first frame only).',
    '4. Keep it fresh with the GitHub Action (below). Numbers in the SVGs are a snapshot of when they were rendered.', '',
    '## CLI: npx livatar readme', '',
    'Usage: `npx livatar readme <username | kit.json> [flags]`',
    '- `--template <name>`: a card set (see Templates). Default "Classic".',
    '- `--cards a,b,c`: exact cards, in README order (overrides the template).',
    '- `--set card.option=value`: per-card option; repeat the flag. Values `true`/`false` become booleans. Only options listed under Cards are valid.',
    `- \`--style <style>\`: the character style. One of: ${styles}.`,
    `- \`--mood <mood>\`: ${'neutral happy sad angry surprised sleepy love wink silly confused laugh cool cry scared smug starstruck'.split(' ').join(', ')}.`,
    '- `--seed <text>`: change the face without changing whose data is shown (default: the username).',
    '- `--theme auto|light|dark|transparent`: auto follows the viewer\'s light/dark setting.',
    '- `--accent "#7f5af0"`: accent colour (hex).',
    '- `--width 840|1000|720|480`: card width. 840 fits a README; 480/720 read better on phones (cards shrink to ~360px there).',
    '- `--roles "Developer, Open source fan"`: rotating role pills in the header. `--greeting "Hi, I\'m {name} 👋"` ({name}, {login}). `--bio "…"`. `--extra "linkedin, youtube"`: more link icons.',
    '- `--headings`: README gets section headings (Tech stack, Projects, …). `--no-credit`: hide the small "made with livatar" line.',
    '- `--demo`: sample data, no network. `--out <dir>`: output folder (default assets). `--png`: PNG snapshots. `--list`: print cards, options, templates, stats and badges.',
    '- Data: public GitHub REST API. With `GITHUB_TOKEN`/`GH_TOKEN` (or a logged-in `gh` CLI) it also reads the full-year contribution calendar (GraphQL). Without a token, activity (commits, PRs, issues, streak) comes from the last ~90 days of public events and is labelled "recent".', '',
    '## CLI: npx livatar scene', '',
    'Usage: `npx livatar scene <preset name | scene.json> [--theme t] [--no-credit] [--out assets] [--file name.svg]` → `<out>/livatar-scene.svg`. `--list` prints presets.', '',
    '## GitHub Action', '',
    '```yaml',
    'name: livatar README art',
    'on:',
    "  schedule: [{ cron: '0 3 * * 1' }] # weekly",
    '  workflow_dispatch:',
    "  push: { paths: ['livatar/**'] }",
    'permissions: { contents: write }',
    'jobs:',
    '  render:',
    '    runs-on: ubuntu-latest',
    '    steps:',
    '      - uses: actions/checkout@v4',
    '      - uses: nuhmanpk/livatar@v1',
    '        with:',
    '          config: livatar/kit.json   # or a scene JSON',
    '          out-dir: assets',
    '```',
    'Inputs: `config` (default livatar/kit.json), `out-dir` (assets), `token` (default github.token; gives the full contribution calendar), `commit` (true: commit and push changes), `commit-message`.', '',
    '## kit.json (profile kit; the studio\'s "livatar/kit.json" download)', '',
    '```json',
    JSON.stringify({ kit: { login: 'octocat', template: 'Full profile', cards: { header: true, stats: true, langs: true, streak: true }, order: ['header', 'stats', 'langs', 'streak'], style: 'memoji', mood: 'happy', kind: '', kindKey: 'kind', seed: '', repoStyle: 'animal', theme: 'auto', accent: '#7f5af0', frame: 'rounded', font: 'system', width: 840, half: true, credit: true, headings: false, greeting: '', roles: 'Developer, Open source fan', bio: null, extra: 'linkedin, youtube', forks: false, hide: 'dotfiles', co: { streak: { layout: 'both' }, langs: { layout: 'donut' } }, badges: { enabled: true, style: 'for-the-badge', align: 'center', color: '', logo: true, on: { followers: true, stars: true }, fields: { user: 'octocat', repo: 'octocat/hello-world' }, stack: 'typescript, react, docker' } } }, null, 2),
    '```',
    '- `cards`: which cards; `order`: README order. `co`: per-card options, same keys as `--set` (`co.<card>.<option>`).',
    '- `half`: stats + languages side by side. `kind`/`kindKey`: a style variant (e.g. animal species: kindKey "species").',
    `- \`frame\`: ${P.FRAMES.join(' | ')}. \`font\`: ${P.FONTS.join(' | ')}.`,
    '- `hide`: repos to skip (comma separated). `forks`: include forked repos. `badges`: see Badges.', '',
    '## Templates', ...Object.entries(P.TEMPLATES).map(([k, t]) => `- ${k}: ${t.desc}. Cards: ${t.cards.join(', ')}${t.look ? `. Look: ${JSON.stringify(t.look)}` : ''}`), '',
    '## Cards and options', 'Every option below is `--set <card>.<option>=<value>` on the CLI, or `co.<card>.<option>` in kit.json.', '', cards, '',
    '## Stats numbers', `stats.set picks a preset; stats.set=custom with stats.pick="a, b, c" picks any of: ${P.STAT_KEYS.join(', ')} (up to 12).`, '',
    '## Badges (shields.io, komarev)', 'Live badges added under the header in the README. Each needs certain fields (badges.fields): user, repo (owner/name), workflow, npm, pypi, crate, docker, gem, vscode, x, youtube, discord, discordInvite, subreddit, linkedin, website, email, coffee, kofi. Styles: ' + P.BADGE_STYLES.join(', ') + '. badges.stack = icon names for tech-stack badges.', ...P.BADGE_LIST.map((b) => `- ${b.id}: ${b.label} [${b.group}] (needs ${b.needs.join(', ')})`), '',
    '## Scene JSON (Scene studio, npx livatar scene, the Action)', '',
    '```json',
    JSON.stringify({ title: 'Meet the team', subtitle: 'They follow your cursor', theme: 'auto', duration: 12, size: 88, gap: 36, perRow: 8, shape: 'circle', cursor: true, credit: true, cast: [{ style: 'buddy', seed: 'ada', name: 'Ada', mood: 'happy', options: {} }, { style: 'animal', seed: 'bob', name: 'Bob', options: { species: 'fox' } }], beats: [{ at: 0.5, for: 2.5, who: 0, do: 'say', text: 'Hello! 👋' }, { at: 3, for: 2, who: 1, do: 'mood', mood: 'love' }, { at: 5, for: 1, who: 1, do: 'poke' }, { at: 6, for: 2, who: 0, do: 'look', target: 1 }, { at: 8, for: 3, who: 1, do: 'sleep' }], stats: [{ glyph: 'star', value: '10k', label: 'stars', color: '#e3b341' }], links: [{ icon: 'github', text: 'Follow', animation: 'bounce' }], file: 'livatar-scene.svg' }, null, 2),
    '```',
    '- beats: `at`/`for` in seconds; `do`: say (text) | mood (mood) | poke | look (target: cast index, left, right, up) | sleep. While someone talks, the others look at them.',
    `- stats glyphs: ${E.STAT_GLYPH_NAMES.join(', ')}. links: any livatar icon name (540+, see https://nuhmanpk.github.io/livatar/icons/).`, '',
    '## Scene presets', ...Object.entries(E.PRESET_GROUPS).map(([g, ks]) => `- ${g}: ${ks.join(', ')}`),
    'Prebuilt, permanent URLs (no render needed): https://nuhmanpk.github.io/livatar/scenes/<slug>.svg, <slug>-light.svg, <slug>-dark.svg, <slug>--<style>.svg (slug = lower-case title with dashes; index: https://nuhmanpk.github.io/livatar/scenes/index.json).', '',
    '## README markup', '',
    '```html',
    '<p align="center">',
    '  <img src="assets/livatar-header.svg" alt="Header for Ada" width="100%">',
    '</p>',
    '<p align="center">',
    '  <img src="assets/livatar-stats.svg" alt="Stats" width="49%">',
    '  <img src="assets/livatar-languages.svg" alt="Languages" width="49%">',
    '</p>',
    '```', '',
    '## Rules and tips', '',
    '- Same seed → same character everywhere. Use the GitHub username as the seed.',
    '- Images in a README cannot be clicked per region: real links go under the image (README.livatar.md does this for Links/Socials).',
    '- theme "auto" switches with the viewer\'s light/dark setting; check both in livatar-preview.html.',
    '- Every file has <title> and <desc>; with prefers-reduced-motion the animation stops and the first state stays readable.',
    '- Keep files under ~400 KB: fewer characters per scene, fewer cards per file. Cards are typically 15–100 KB.',
    '- Do not invent cards, options, styles or badge ids: everything valid is listed here (or run --list).', '',
  ]
  await writeFile(r('demo/readme/llms.txt'), lines.join('\n'))
}
console.log('llms-full.txt written')

// Drop README HTML (hero images, wrappers) but keep <tags> inside code blocks and `inline code`.
function stripHtml(md) {
  return md.split(/(```[\s\S]*?```|`[^`\n]*`)/).map((part, i) => (i % 2 ? part : part.replace(/<[^>]+>/g, ''))).join('')
}
