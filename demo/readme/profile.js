// GitHub profile README kit: turns a GitHub user's public data into a set of animated SVG cards
// (header, stats, languages, top repos, socials, footer). Like engine.js, every movement is CSS,
// so the files work as README images. No requests are made here: fetchProfile() is separate.
import { renderScene, begin, doc, esc, f, pc, themeCss, face, ICONS } from './engine.js'
import { icon } from '../../dist/icons.js'

// ---------- data ----------

/** Load a user's public profile and repos from the GitHub REST API (no token: 60 requests/hour per IP). */
export const DEFAULT_LOGIN = 'nuhmanpk'
const CACHE_MS = 60 * 60 * 1000 // GitHub allows ~60 anonymous lookups an hour: reuse a result for an hour

/** err.manual = true when the lookup was blocked or rate limited, so the page can offer manual entry. */
export async function fetchProfile(login, token) {
  login = login.trim().replace(/^@/, '').replace(/^https?:\/\/github\.com\//, '').replace(/\/.*$/, '')
  const key = 'livatar-gh:' + login.toLowerCase()
  try { const c = JSON.parse(localStorage.getItem(key)); if (c && Date.now() - c.at < CACHE_MS) return c.data } catch {}
  const blocked = () => Object.assign(new Error('GitHub is limiting lookups right now (about 60 an hour). Enter your details manually below, or try again later.'), { manual: true })
  const get = async (path) => {
    let r
    try { r = await fetch('https://api.github.com' + path, { headers: { Accept: 'application/vnd.github+json', ...(token ? { Authorization: `Bearer ${token}` } : null) } }) } catch { throw Object.assign(new Error("Couldn't reach GitHub (offline or blocked). Enter your details manually below."), { manual: true }) }
    if (r.status === 404) throw new Error(`No GitHub user called "${login}". Check the spelling.`)
    if (r.status === 403 || r.status === 429) throw blocked()
    if (!r.ok) throw Object.assign(new Error(`GitHub answered ${r.status}. Enter your details manually below.`), { manual: true })
    return r.json()
  }
  const u = encodeURIComponent(login)
  const [user, repos] = await Promise.all([get(`/users/${u}`), get(`/users/${u}/repos?per_page=100&sort=pushed`)])
  const data = toProfile(user, repos)
  try { localStorage.setItem(key, JSON.stringify({ at: Date.now(), data })) } catch {}
  return data
}

/** Keep only what the cards need (also the shape of the demo data). */
export function toProfile(user, repos) {
  const own = repos.filter((r) => !r.fork && !r.archived)
  const langs = {}
  for (const r of own) if (r.language) langs[r.language] = (langs[r.language] ?? 0) + Math.max(1, r.size ?? 1) ** 0.5 + 4
  return {
    login: user.login, name: user.name || user.login, bio: user.bio || '', location: user.location || '', company: (user.company || '').replace(/^@/, ''),
    blog: user.blog || '', twitter: user.twitter_username || '', email: user.email || '',
    followers: user.followers ?? 0, following: user.following ?? 0, publicRepos: user.public_repos ?? own.length,
    createdAt: user.created_at,
    stars: own.reduce((a, r) => a + (r.stargazers_count ?? 0), 0),
    forks: own.reduce((a, r) => a + (r.forks_count ?? 0), 0),
    langs,
    repos: repos.map((r) => ({ name: r.name, description: r.description || '', language: r.language || '', stars: r.stargazers_count ?? 0, forks: r.forks_count ?? 0, fork: !!r.fork, archived: !!r.archived })),
  }
}

export const DEMO = toProfile(
  { login: 'octo-ada', name: 'Ada Lovelace', bio: 'Building tiny tools with big smiles. Open source, animation and design systems.', location: 'London', company: '@analytical-engine', blog: 'https://ada.dev', twitter_username: 'ada', followers: 1284, following: 87, public_repos: 42, created_at: '2016-03-10T00:00:00Z' },
  [
    ['livatar', 'Tiny animated SVG avatars that follow your cursor', 'TypeScript', 2140, 96, 900],
    ['tiny-charts', 'Charts in 2 KB, no dependencies', 'JavaScript', 812, 40, 400],
    ['ferris-cli', 'A friendly CLI for everyday chores', 'Rust', 455, 21, 600],
    ['notebook', 'Notes on numbers, music and machines', 'Python', 230, 18, 300],
    ['dotfiles', 'My shell, editor and terminal setup', 'Shell', 120, 30, 50],
    ['gopher-api', 'Small HTTP service template', 'Go', 96, 12, 200],
    ['pixel-ui', 'Pixel-art UI kit for the web', 'CSS', 74, 5, 150],
  ].map(([name, description, language, stargazers_count, forks_count, size]) => ({ name, description, language, stargazers_count, forks_count, size }))
)

// ---------- helpers ----------

const LANG_COLORS = { JavaScript: '#f1e05a', TypeScript: '#3178c6', Python: '#3572A5', Java: '#b07219', Go: '#00ADD8', Rust: '#dea584', 'C++': '#f34b7d', C: '#555555', 'C#': '#178600', Ruby: '#701516', PHP: '#4F5D95', Swift: '#F05138', Kotlin: '#A97BFF', Dart: '#00B4AB', HTML: '#e34c26', CSS: '#663399', SCSS: '#c6538c', Shell: '#89e051', Vue: '#41b883', Svelte: '#ff3e00', Lua: '#000080', Elixir: '#6e4a7e', Haskell: '#5e5086', Scala: '#c22d40', R: '#198CE7', 'Jupyter Notebook': '#DA5B0B', Zig: '#ec915c', Nix: '#7e7eff', Astro: '#ff5a03', MDX: '#fcb32c', Dockerfile: '#384d54', Clojure: '#db5855', OCaml: '#ef7a08', Julia: '#a270ba', Perl: '#0298c3', Solidity: '#AA6746', Elm: '#60B5CC', 'Objective-C': '#438eff', Makefile: '#427819', TeX: '#3D6117' }
const langColor = (l) => LANG_COLORS[l] ?? `hsl(${[...l].reduce((a, c) => a + c.charCodeAt(0) * 37, 0) % 360} 55% 55%)`
const short = (n) => (n >= 1e6 ? (n / 1e6).toFixed(1).replace(/\.0$/, '') + 'M' : n >= 1e4 ? Math.round(n / 1e3) + 'k' : n >= 1e3 ? (n / 1e3).toFixed(1).replace(/\.0$/, '') + 'k' : String(n))
const clip = (s, n) => ([...s].length > n ? [...s].slice(0, n - 1).join('').trimEnd() + '…' : s)
/** Split text into at most `lines` lines of about `n` characters. */
const wrap = (s, n, lines) => {
  const out = [''], words = s.split(/\s+/)
  for (const w of words) {
    if ((out.at(-1) + ' ' + w).trim().length > n) { if (out.length === lines) { out[lines - 1] = clip(out[lines - 1] + ' ' + w, n); return out } out.push(w) } else out[out.length - 1] = (out.at(-1) + ' ' + w).trim()
  }
  return out.filter(Boolean)
}
const yearsSince = (iso) => Math.max(0, Math.floor((Date.now() - new Date(iso)) / 3.15576e10))

// small original glyphs drawn on a 16×16 grid, filled with currentColor via class
const GLYPH = {
  star: 'M8 1.5l1.9 4 4.4.5-3.3 3 .9 4.4L8 11.2 4.1 13.4 5 9 1.7 6l4.4-.5z',
  repo: 'M3 2.5h8.5a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4.5A1.5 1.5 0 0 1 3 12V2.5zm1.5 1V11h6.5V3.5zM4.5 12.5h6.5',
  people: 'M5.5 7.5a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5zm5.5.5a2 2 0 1 1 0-4 2 2 0 0 1 0 4zM1 13.5c0-2.5 2-4 4.5-4s4.5 1.5 4.5 4zm10.5 0c0-1.2-.4-2.3-1.1-3.1.4-.1.7-.1 1.1-.1 2 0 3.5 1.2 3.5 3.2z',
  eye: 'M8 3.5c3.2 0 5.6 2.2 6.5 4.5-.9 2.3-3.3 4.5-6.5 4.5S2.4 10.3 1.5 8C2.4 5.7 4.8 3.5 8 3.5zm0 2a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z',
  fork: 'M4 1.5a2 2 0 0 1 .9 3.8V6c0 .6.4 1 1 1h4.2c.6 0 1-.4 1-1v-.7a2 2 0 1 1 1.8 0V6c0 1.6-1.2 2.8-2.8 2.8H8.9v1.9a2 2 0 1 1-1.8 0V8.8H5.9C4.3 8.8 3.1 7.6 3.1 6v-.7A2 2 0 0 1 4 1.5z',
  cake: 'M3 8h10v6H3zM2 14h12M5 8V6m3 2V5.5M11 8V6M5 4.5v.01M8 3.5v.01M11 4.5v.01',
  pin: 'M8 1.5a4.5 4.5 0 0 1 4.5 4.5c0 3.3-4.5 8.5-4.5 8.5S3.5 9.3 3.5 6A4.5 4.5 0 0 1 8 1.5zm0 3a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z',
}
const STROKED = new Set(['repo', 'cake'])
const glyph = (k, x, y, s, cls = 'acc') => `<svg x="${f(x)}" y="${f(y)}" width="${s}" height="${s}" viewBox="0 0 16 16"><path d="${GLYPH[k]}" ${STROKED.has(k) ? `class="${cls}-s" fill="none" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"` : `class="${cls}"`}/></svg>`
/** A brand icon (livatar/icons) positioned at x,y. */
const brand = (name, x, y, s, animation = 'none') => {
  if (!ICONS[name]) return ''
  return icon(name, { size: s, animation }).replace(/^<svg([^>]*?)width="\d+" height="\d+"/, `<svg$1x="${f(x)}" y="${f(y)}" width="${s}" height="${s}"`)
}
const langIcon = (l) => {
  const k = l.toLowerCase().replace(/\+\+/g, 'plusplus').replace(/#/g, 'sharp').replace(/[^a-z0-9]/g, '')
  return ICONS[k] ? k : k === 'shell' && ICONS.gnubash ? 'gnubash' : k === 'jupyternotebook' && ICONS.jupyter ? 'jupyter' : null
}

/** Card frame + theme. o = { theme, accent }. */
const card = (W, H, body, css, o, extraLight = '', extraDark = '') => {
  const bg = o.theme === 'transparent' ? '' : `<rect width="${W}" height="${H}" rx="18" class="bg"/><rect x=".75" y=".75" width="${W - 1.5}" height="${H - 1.5}" rx="18" fill="none" class="line" stroke-width="1.5"/>`
  const a = o.accent || '#7f5af0'
  const light = `.acc{fill:${a}}.acc-s{stroke:${a}}.muted-s{stroke:#6b6478}.track{fill:#f1ece4}.tile{fill:#ffffff;stroke:#ece6dc}` + extraLight
  const dark = `.acc{fill:${a}}.acc-s{stroke:${a}}.muted-s{stroke:#a39db3}.track{fill:#2b2738}.tile{fill:#1d1a28;stroke:#2b2738}` + extraDark
  const once = `@keyframes pop{0%{opacity:0;transform:translateY(8px) scale(.96)}100%{opacity:1;transform:none}}.pop{opacity:0;animation:pop .55s cubic-bezier(.3,1.4,.5,1) forwards}`
  return doc(W, H, bg + body, once + '\n' + css, themeCss(o.theme === 'transparent' ? 'auto' : o.theme, light, dark))
}
const delay = (s) => `style="animation-delay:${f(s)}s"`

// ---------- cards ----------

/** Big greeting: your character + name + typed rotating roles + location/company + bio. */
export function headerCard(p, o) {
  begin('header' + p.login + JSON.stringify(o))
  const W = o.width, H = 230, dur = Math.max(6, (o.roles.length || 1) * 3)
  const n = o.roles.length, css = [], body = []
  const tx = 228, ty = 98
  // roles: a pill under the name. Each role slides up in, holds, then slides up and out as the next arrives.
  const talk = []
  const pillW = (r) => Math.min(W - tx - 24, [...r].length * 8.6 + 34)
  o.roles.forEach((role, k) => {
    const a = (k / n) * 100, b = ((k + 1) / n) * 100, e = Math.min(4, (b - a) * 0.12)
    const id = `ro${k}`, w = pillW(role)
    talk.push([a + 0.5, Math.min(b, a + e + 8)])
    const hidden = (y) => `{opacity:0;transform:translateY(${y}px)}`
    const shown = '{opacity:1;transform:translateY(0)}'
    const kf = n === 1 ? `0%,100%${shown}`
      : k === 0 ? `0%${shown}${pc(b - e)}${shown}${pc(b)}${hidden(-14)}${pc(100 - e)}${hidden(14)}100%${shown}`
      : `0%,${pc(a - e)}${hidden(14)}${pc(a)}${shown}${pc(b - e)}${shown}${pc(b)},100%${hidden(-14)}`
    css.push(`@keyframes ${id}{${kf}}.${id}{animation:${id} ${dur}s cubic-bezier(.45,0,.2,1) infinite}`)
    body.push(`<g class="${id}"><rect x="${tx}" y="${ty}" width="${f(w)}" height="32" rx="16" class="acc" opacity=".12"/><rect x="${tx + 0.75}" y="${ty + 0.75}" width="${f(w - 1.5)}" height="30.5" rx="15.25" fill="none" class="acc-s" stroke-width="1.5"/><circle cx="${tx + 15}" cy="${ty + 16}" r="4" class="acc"/><text x="${tx + 26}" y="${ty + 21.5}" class="fg" font-size="15" font-weight="700">${esc(clip(role, Math.floor((W - tx - 60) / 8.6)))}</text></g>`)
  })
  if (n > 1) body.splice(body.length - n, 0, `<clipPath id="roc"><rect x="${tx - 4}" y="${ty - 2}" width="${W - tx}" height="36"/></clipPath>`)
  // the pills live inside a clip so they slide in from under a line
  if (n > 1) { const pills = body.splice(body.length - n, n); body.push(`<g clip-path="url(#roc)">${pills.join('')}</g>`) }
  const fc = face(o.style, { seed: p.login, x: 44, y: 38, size: 154, mood: o.mood, dur, talk, options: o.options })
  css.push(fc.css)
  body.push(fc.svg)
  // soft accent blobs behind the face
  css.push(`@keyframes drift{0%,100%{transform:translate(0,0)}50%{transform:translate(4px,-6px)}}.drift{animation:drift 6s ease-in-out infinite}`)
  body.unshift(`<circle class="acc drift" cx="70" cy="60" r="10" opacity=".18"/><circle class="acc drift" ${delay(-3)} cx="196" cy="186" r="7" opacity=".22"/><circle class="acc" cx="121" cy="115" r="86" opacity=".08"/>`)
  const greet = (o.greeting || "Hi, I'm {name} 👋").replace('{name}', p.name).replace('{login}', p.login)
  body.push(`<text x="${tx}" y="74" class="fg pop" font-size="34" font-weight="800" letter-spacing="-0.6">${esc(clip(greet, Math.floor((W - tx - 24) / 18)))}</text>`)
  const metaMax = W - tx - 24
  let mx = tx
  const meta = []
  if (p.location) meta.push(['pin', p.location])
  if (p.company) meta.push(['people', p.company])
  if (p.createdAt) meta.push(['cake', `${yearsSince(p.createdAt)}y on GitHub`])
  meta.forEach(([g, t], k) => {
    const tw = 22 + [...t].length * 7.4
    if (mx + tw - tx > metaMax) return
    body.push(`<g class="pop" ${delay(0.15 + k * 0.1)}>${glyph(g, mx, 150, 15, 'muted')}<text x="${f(mx + 20)}" y="162" class="muted" font-size="14">${esc(t)}</text></g>`)
    mx += tw + 14
  })
  wrap(p.bio, Math.floor(metaMax / 7.6), 2).forEach((line, k) => body.push(`<text x="${tx}" y="${190 + k * 20}" class="fg pop" ${delay(0.35 + k * 0.1)} font-size="14.5">${esc(line)}</text>`))
  return card(W, H, `<title>${esc(greet)}</title>` + body.join('\n'), css.join('\n'), o)
}

/** Six stat tiles that pop in, watched by a small character. */
export function statsCard(p, o) {
  begin('stats' + p.login)
  const W = o.half ? Math.round(o.width / 2 - 8) : o.width
  const stats = [['star', short(p.stars), 'Stars'], ['repo', short(p.publicRepos), 'Repos'], ['people', short(p.followers), 'Followers'], ['fork', short(p.forks), 'Forks'], ['eye', short(p.following), 'Following'], ['cake', yearsSince(p.createdAt) + 'y', 'On GitHub']]
  const cols = W < 600 ? 3 : 6, rows = Math.ceil(stats.length / cols)
  const pad = 20, gap = 10, tw = (W - pad * 2 - gap * (cols - 1)) / cols, th = 72, top = 62
  const H = top + rows * th + (rows - 1) * gap + pad
  const body = [`<text x="${pad}" y="38" class="fg" font-size="18" font-weight="800">${esc(o.statsTitle || 'GitHub stats')}</text>`]
  stats.forEach(([g, v, l], i) => {
    const x = pad + (i % cols) * (tw + gap), y = top + Math.floor(i / cols) * (th + gap)
    body.push(`<g class="pop" ${delay(0.1 + i * 0.09)}><rect x="${f(x)}" y="${y}" width="${f(tw)}" height="${th}" rx="12" class="tile" stroke-width="1.2"/>${glyph(g, x + 12, y + 12, 16)}<text x="${f(x + 12)}" y="${y + 52}" class="fg" font-size="24" font-weight="800">${esc(v)}</text><text x="${f(x + tw - 10)}" y="${y + 25}" text-anchor="end" class="muted" font-size="11.5" font-weight="600">${esc(l)}</text></g>`)
  })
  const fc = face(o.style, { seed: p.login, x: W - pad - 44, y: 10, size: 44, mood: o.mood, dur: 9, options: o.options, looks: [[0, -0.6, 0.8], [40, -0.6, 0.8], [46, 0.2, 0.9], [80, 0.2, 0.9], [86, -0.6, 0.8], [100, -0.6, 0.8]] })
  body.push(fc.svg)
  return card(W, H, `<title>${esc(p.name)}: ${stats.map((s) => s[1] + ' ' + s[2]).join(', ')}</title>` + body.join('\n'), fc.css, o)
}

/** Language share from your own repos: a bar whose segments grow in, plus a legend. */
export function langsCard(p, o) {
  begin('langs' + p.login)
  const W = o.half ? Math.round(o.width / 2 - 8) : o.width
  const all = Object.entries(p.langs).sort((a, b) => b[1] - a[1])
  const total = all.reduce((a, [, v]) => a + v, 0) || 1
  const top = all.slice(0, o.langCount || 6)
  const rest = all.slice(top.length).reduce((a, [, v]) => a + v, 0)
  if (rest) top.push(['Other', rest])
  const pad = 20, bw = W - pad * 2, by = 62
  const cols = W < 600 ? 2 : 3, rowH = 26
  // side by side with the stats card: same height so the pair lines up
  const H = Math.max(by + 14 + 22 + Math.ceil(top.length / cols) * rowH + pad - 6, o.half && W < 600 ? 236 : 0)
  const body = [`<text x="${pad}" y="38" class="fg" font-size="18" font-weight="800">${esc(o.langsTitle || 'Most used languages')}</text>`, `<clipPath id="lbar"><rect x="${pad}" y="${by}" width="${bw}" height="12" rx="6"/></clipPath><rect x="${pad}" y="${by}" width="${bw}" height="12" rx="6" class="track"/>`]
  const css = ['@keyframes grow{0%{transform:scaleX(0)}100%{transform:scaleX(1)}}.grow{transform:scaleX(0);transform-origin:0 50%;animation:grow .9s cubic-bezier(.5,0,.2,1) forwards}']
  let x = pad
  const segs = top.map(([l, v], i) => {
    const w = (v / total) * bw, s = `<rect class="grow" ${delay(0.15 + i * 0.12)} x="${f(x)}" y="${by}" width="${f(w + 0.5)}" height="12" fill="${l === 'Other' ? '#9a93a8' : langColor(l)}"/>`
    x += w; return s
  })
  body.push(`<g clip-path="url(#lbar)">${segs.join('')}</g>`)
  if (!top.length) body.push(`<text x="${pad}" y="${by + 40}" class="muted" font-size="13">No public code yet</text>`)
  const cw = bw / cols
  top.forEach(([l, v], i) => {
    const lx = pad + (i % cols) * cw, ly = by + 40 + Math.floor(i / cols) * rowH
    const ic = l !== 'Other' && o.langIcons !== false && langIcon(l)
    const mark = ic ? brand(ic, lx, ly - 13, 16) : `<circle cx="${f(lx + 6)}" cy="${ly - 5}" r="5" fill="${l === 'Other' ? '#9a93a8' : langColor(l)}"/>`
    body.push(`<g class="pop" ${delay(0.5 + i * 0.07)}>${mark}<text x="${f(lx + 22)}" y="${ly}" class="fg" font-size="13" font-weight="600">${esc(clip(l, 16))}</text><text x="${f(lx + cw - 12)}" y="${ly}" text-anchor="end" class="muted" font-size="12.5">${((v / total) * 100).toFixed(1)}%</text></g>`)
  })
  const fc = face(o.style, { seed: p.login, x: W - pad - 44, y: 10, size: 44, mood: 'happy', dur: 8, options: o.options, looks: [[0, -0.7, 0.9], [50, -0.2, 0.9], [100, -0.7, 0.9]] })
  body.push(fc.svg); css.push(fc.css)
  return card(W, H, `<title>Languages: ${top.map(([l, v]) => `${l} ${((v / total) * 100).toFixed(0)}%`).join(', ')}</title>` + body.join('\n'), css.join('\n'), o)
}

/** Top repositories by stars, each with its own little character. */
export function reposCard(p, o) {
  begin('repos' + p.login)
  const W = o.width
  const list = p.repos.filter((r) => (o.includeForks || !r.fork) && !r.archived && !(o.hideRepos || []).includes(r.name)).sort((a, b) => b.stars - a.stars || b.forks - a.forks).slice(0, o.repoCount || 4)
  const cols = W < 600 ? 1 : 2, pad = 20, gap = 12, cw = (W - pad * 2 - gap * (cols - 1)) / cols, ch = 112, top = 58
  const H = top + Math.max(1, Math.ceil(list.length / cols)) * (ch + gap) - gap + pad
  const css = [], body = [`<text x="${pad}" y="38" class="fg" font-size="18" font-weight="800">${esc(o.reposTitle || 'Top repositories')}</text>`]
  list.forEach((r, i) => {
    const x = pad + (i % cols) * (cw + gap), y = top + Math.floor(i / cols) * (ch + gap)
    const fc = face(o.repoStyle || 'animal', { seed: r.name, x: x + 14, y: y + 14, size: 40, dur: 7 + (i % 3), mood: r.stars > 99 ? 'happy' : undefined })
    css.push(fc.css)
    const desc = wrap(r.description || 'No description', Math.floor((cw - 78) / 6.6), 2)
    let foot = `<circle cx="${f(x + 72)}" cy="${y + ch - 20}" r="5" fill="${r.language ? langColor(r.language) : '#9a93a8'}"/><text x="${f(x + 82)}" y="${y + ch - 16}" class="muted" font-size="12">${esc(r.language || '—')}</text>`
    const fx = x + 82 + Math.max(40, [...(r.language || '—')].length * 7) + 14
    foot += `${glyph('star', fx, y + ch - 29, 13, 'muted')}<text x="${f(fx + 17)}" y="${y + ch - 16}" class="muted" font-size="12">${short(r.stars)}</text>`
    foot += `${glyph('fork', fx + 30 + short(r.stars).length * 7, y + ch - 29, 13, 'muted')}<text x="${f(fx + 47 + short(r.stars).length * 7)}" y="${y + ch - 16}" class="muted" font-size="12">${short(r.forks)}</text>`
    body.push(`<g class="pop" ${delay(0.1 + i * 0.1)}><rect x="${f(x)}" y="${y}" width="${f(cw)}" height="${ch}" rx="14" class="tile" stroke-width="1.2"/>${fc.svg}<text x="${f(x + 68)}" y="${y + 30}" class="acc" font-size="15" font-weight="800">${esc(clip(r.name, Math.floor((cw - 82) / 8.6)))}</text>${desc.map((d, k) => `<text x="${f(x + 68)}" y="${y + 52 + k * 17}" class="muted" font-size="12.5">${esc(d)}</text>`).join('')}${foot}</g>`)
  })
  if (!list.length) body.push(`<text x="${pad}" y="${top + 30}" class="muted" font-size="13">No public repositories yet</text>`)
  return card(W, H, `<title>Top repositories: ${list.map((r) => r.name).join(', ')}</title>` + body.join('\n'), css.join('\n'), o)
}

/** Social buttons from the profile (plus extras), introduced by your character. Uses the scene engine. */
export function socialLinks(p, o) {
  const links = [{ icon: 'github', text: p.login, animation: 'wiggle' }]
  if (p.twitter) links.push({ icon: 'x', text: '@' + p.twitter, animation: 'tada' })
  const blog = p.blog.replace(/^https?:\/\//, '').replace(/\/$/, '')
  const site = /linkedin\.com/.test(blog) ? 'linkedin' : /youtube\.com|youtu\.be/.test(blog) ? 'youtube' : /dev\.to/.test(blog) ? 'devdotto' : /medium\.com/.test(blog) ? 'medium' : /bsky\.app/.test(blog) ? 'bluesky' : null
  if (blog) links.push({ icon: site && ICONS[site] ? site : 'githubpages', text: clip(blog.replace(/^(www\.)?(linkedin\.com\/in\/|youtube\.com\/@?)/, ''), 22), animation: 'bounce' })
  for (const x of o.extraSocials ?? []) if (ICONS[x.icon]) links.push({ animation: 'bounce', ...x })
  return links.filter((l) => ICONS[l.icon])
}
export function socialsCard(p, o) {
  return renderScene({
    theme: o.theme, duration: 10, size: 84, width: o.width, title: o.socialsTitle || "Let's connect", cast: [{ style: o.style, seed: p.login, mood: o.mood, options: o.options }],
    beats: [{ at: 0.5, for: 3, who: 0, do: 'say', text: o.socialsLine || 'Say hi anywhere! 👋' }, { at: 4.2, for: 1, who: 0, do: 'poke' }, { at: 5, for: 3, who: 0, do: 'mood', mood: 'love' }],
    links: socialLinks(p, o),
  })
}

/** A crowd that waves goodbye, seeded from your login so it is yours. */
export function footerCard(p, o) {
  const mix = ['buddy', 'animal', 'memoji', 'bot', 'ghost', 'food', 'plant', 'planet', 'monster', 'emoji']
  const n = Math.max(3, Math.min(9, Math.floor((o.width - 64) / 76)))
  return renderScene({
    theme: o.theme, duration: 10, size: 56, gap: 14, perRow: n, width: o.width, title: o.footerTitle || 'Thanks for visiting!', subtitle: `${p.name} · github.com/${p.login}`,
    cast: Array.from({ length: n }, (_, i) => ({ style: i === Math.floor(n / 2) ? o.style : mix[i % mix.length], seed: i === Math.floor(n / 2) ? p.login : p.login + i, options: i === Math.floor(n / 2) ? o.options : undefined })),
    beats: [...Array.from({ length: n }, (_, i) => ({ at: 1 + i * 0.5, for: 1.5, who: i, do: 'mood', mood: i % 2 ? 'love' : 'happy' })), { at: 6, for: 2.5, who: Math.floor(n / 2), do: 'say', text: 'Bye! 👋' }],
  })
}


// ---------- creative cards (same data, different stories) ----------

const topLangs = (p, n) => {
  const all = Object.entries(p.langs).sort((a, b) => b[1] - a[1]), total = all.reduce((a, [, v]) => a + v, 0) || 1
  return all.slice(0, n).map(([l, v]) => ({ l, pct: (v / total) * 100 }))
}
const topRepos = (p, o, n) => p.repos.filter((r) => (o.includeForks || !r.fork) && !r.archived && !(o.hideRepos || []).includes(r.name)).sort((a, b) => b.stars - a.stars || b.forks - a.forks).slice(0, n)

/** A terminal session: `whoami`, `ls repos`, `cat stack` lines appear one by one, then loop. */
export function terminalCard(p, o) {
  begin('term' + p.login)
  const W = o.width, pad = 22, lh = 21, dur = 14
  const langs = topLangs(p, 5), repos = topRepos(p, o, 4)
  const lines = [
    ['cmd', `whoami`], ['out', `${p.name}${p.location ? ' · ' + p.location : ''}`], ['dim', clip(p.bio || 'Building things on GitHub', Math.floor((W - 200) / 7.8))],
    ['cmd', `gh stats`], ['out', `★ ${short(p.stars)} stars   ⑂ ${short(p.forks)} forks   ${short(p.followers)} followers   ${p.publicRepos} repos`],
    ['cmd', `ls ~/projects`], ['out', repos.map((r) => r.name).join('   ') || '(empty)'],
    ['cmd', `cat stack.txt`], ['out', langs.map((x) => x.l).join(' · ') || '—'],
    ['cmd', `echo $STATUS`], ['ok', (o.roles?.[0] || 'Open to collaborate') + ' ✓'],
  ]
  const top = 52, H = top + lines.length * lh + pad + 4
  const css = [], body = []
  body.push(`<rect x="0" y="0" width="${W}" height="38" rx="18" class="track"/><rect x="0" y="20" width="${W}" height="18" class="track"/>`)
  ;['#ff5f57', '#febc2e', '#28c840'].forEach((c, i) => body.push(`<circle cx="${22 + i * 18}" cy="19" r="6" fill="${c}"/>`))
  body.push(`<text x="${W / 2}" y="24" text-anchor="middle" class="muted mono" font-size="12">${esc(p.login)}@github: ~</text>`)
  const step = 45 / lines.length
  lines.forEach(([kind, t], i) => {
    const a = 2 + i * step, id = `tl${i}`
    css.push(`@keyframes ${id}{0%,${pc(a)}{opacity:0}${pc(a + 0.6)},96%{opacity:1}100%{opacity:0}}.${id}{opacity:0;animation:${id} ${dur}s steps(1,end) infinite}`)
    const y = top + i * lh + 12
    const txt = kind === 'cmd' ? `<tspan class="acc">❯</tspan> <tspan class="fg" font-weight="700">${esc(t)}</tspan>` : `<tspan class="${kind === 'dim' ? 'muted' : 'fg'}"${kind === 'ok' ? ' fill="#1f9d55"' : ''}>${esc(clip(t, Math.floor((W - pad * 2 - 90) / 7.8)))}</tspan>`
    body.push(`<text class="${id} mono" x="${pad}" y="${y}" font-size="13.5">${txt}</text>`)
  })
  // blinking cursor after the last line
  css.push(`@keyframes cblink{0%,49%{opacity:1}50%,100%{opacity:0}}.cblink{animation:cblink 1s steps(1,end) infinite}`)
  body.push(`<rect class="cblink acc" x="${pad}" y="${top + lines.length * lh - 2}" width="8" height="15"/>`)
  const fc = face(o.style, { seed: p.login, x: W - pad - 76, y: 52, size: 76, mood: o.mood, dur, options: o.options, talk: [[2, 30]], looks: [[0, -0.8, 0.3], [60, -0.8, 0.5], [70, 0, 0], [100, -0.8, 0.3]] })
  css.push(fc.css); body.push(fc.svg)
  return card(W, H, `<title>${esc(p.name)} in a terminal</title>` + body.join('\n'), css.join('\n'), o)
}

/** RPG character sheet: level from years, class from top language, attribute bars from stats. */
export function rpgCard(p, o) {
  begin('rpg' + p.login)
  const W = o.width, H = 250, pad = 22
  const years = yearsSince(p.createdAt), lang = topLangs(p, 1)[0]?.l || 'Code'
  const CLASS = { TypeScript: 'Type Sorcerer', JavaScript: 'Script Rogue', Python: 'Serpent Sage', Rust: 'Iron Paladin', Go: 'Gopher Ranger', Java: 'Bean Knight', 'C++': 'Template Warlock', C: 'Pointer Monk', Ruby: 'Gem Bard', PHP: 'Elephant Tamer', Swift: 'Swift Archer', Kotlin: 'Island Druid', HTML: 'Markup Mason', CSS: 'Style Illusionist', Shell: 'Shell Shaman', Dart: 'Dart Duelist' }
  const klass = CLASS[lang] || `${lang} Adventurer`
  const lvl = Math.max(1, Math.round(years * 3 + Math.log2(1 + p.stars) * 2 + Math.log2(1 + p.publicRepos)))
  const cap = (v, m) => Math.max(0.06, Math.min(1, Math.log10(1 + v) / Math.log10(1 + m)))
  const attrs = [['STR', 'stars', p.stars, cap(p.stars, 5000)], ['INT', 'repos', p.publicRepos, cap(p.publicRepos, 300)], ['CHA', 'followers', p.followers, cap(p.followers, 5000)], ['DEX', 'forks', p.forks, cap(p.forks, 2000)], ['WIS', 'years', years, Math.min(1, years / 15 + 0.06)]]
  const css = ['@keyframes grow{0%{transform:scaleX(0)}100%{transform:scaleX(1)}}.grow{transform:scaleX(0);transform-origin:0 50%;animation:grow 1s cubic-bezier(.5,0,.2,1) forwards}', '@keyframes shine{0%,70%{transform:translateX(-60px)}100%{transform:translateX(260px)}}.shine{animation:shine 4s ease-in-out infinite}']
  const body = []
  // portrait frame
  body.push(`<rect x="${pad}" y="${pad}" width="190" height="${H - pad * 2}" rx="14" class="tile" stroke-width="1.5"/><rect x="${pad + 6}" y="${pad + 6}" width="178" height="${H - pad * 2 - 12}" rx="10" fill="none" class="acc-s" stroke-width="1" stroke-dasharray="3 4"/>`)
  const fc = face(o.style, { seed: p.login, x: pad + 27, y: pad + 22, size: 136, mood: o.mood, dur: 10, options: o.options })
  css.push(fc.css); body.push(fc.svg)
  body.push(`<rect x="${pad + 45}" y="${H - pad - 44}" width="100" height="26" rx="13" class="acc"/><text x="${pad + 95}" y="${H - pad - 26}" text-anchor="middle" fill="#fff" font-size="13" font-weight="800">LV ${lvl}</text>`)
  const x0 = pad + 214, bw = W - x0 - pad - 150
  body.push(`<text x="${x0}" y="${pad + 26}" class="fg" font-size="24" font-weight="800">${esc(clip(p.name, 24))}</text><text x="${x0}" y="${pad + 48}" class="acc" font-size="14" font-weight="700">${esc(klass)}</text><text x="${W - pad}" y="${pad + 48}" text-anchor="end" class="muted" font-size="12">${esc('@' + p.login)}</text>`)
  attrs.forEach(([k, label, v, r], i) => {
    const y = pad + 74 + i * 30
    body.push(`<text x="${x0}" y="${y + 11}" class="fg mono" font-size="13" font-weight="800">${k}</text><rect x="${x0 + 44}" y="${y}" width="${f(bw)}" height="14" rx="7" class="track"/><g clip-path="url(#rb${i})"><rect class="grow acc" style="animation-delay:${f(0.2 + i * 0.15)}s" x="${x0 + 44}" y="${y}" width="${f(bw * r)}" height="14" rx="7"/><rect class="shine" x="${x0 + 44}" y="${y}" width="24" height="14" fill="#fff" opacity=".35"/></g><clipPath id="rb${i}"><rect x="${x0 + 44}" y="${y}" width="${f(bw * r)}" height="14" rx="7"/></clipPath><text x="${W - pad}" y="${y + 12}" text-anchor="end" class="muted" font-size="12.5"><tspan class="fg" font-weight="800">${esc(short(v))}</tspan> ${label}</text>`)
  })
  return card(W, H, `<title>${esc(p.name)}, level ${lvl} ${esc(klass)}</title>` + body.join('\n'), css.join('\n'), o)
}

/** Your character in the middle, top languages orbiting as planets. */
export function orbitCard(p, o) {
  begin('orbit' + p.login)
  const W = o.width, H = 300, cx = W / 2, cy = H / 2 + 6
  const langs = topLangs(p, 6), css = [], body = []
  body.push(`<text x="24" y="38" class="fg" font-size="18" font-weight="800">${esc(o.orbitTitle || 'My universe')}</text>`)
  // stars twinkling in the background
  for (let i = 0; i < 26; i++) {
    const sx = (i * 137.5) % W, sy = 50 + ((i * 89) % (H - 60)), id = `tw${i % 4}`
    body.push(`<circle class="${id}" cx="${f(sx)}" cy="${f(sy)}" r="${i % 3 ? 1.2 : 1.8}" class="muted" opacity=".5"/>`.replace(`class="${id}" `, '').replace('class="muted"', `class="muted ${id}"`))
  }
  for (let k = 0; k < 4; k++) css.push(`@keyframes tw${k}{0%,100%{opacity:.15}50%{opacity:.7}}.tw${k}{animation:tw${k} ${2 + k * 0.7}s ease-in-out infinite ${k * -0.6}s}`)
  langs.forEach(({ l, pct }, i) => {
    const rx = 120 + i * 46, ry = rx * 0.32, period = 10 + i * 4, r = 6 + Math.sqrt(pct) * 1.6
    body.push(`<ellipse cx="${f(cx)}" cy="${f(cy)}" rx="${f(rx)}" ry="${f(ry)}" fill="none" class="line" stroke-width="1.2" stroke-dasharray="2 5"/>`)
    // move along the ellipse with keyframes (12 points) — planets pass behind the character on the far side
    const pts = Array.from({ length: 13 }, (_, k) => { const t = (k / 12) * Math.PI * 2 + i; return [k / 12 * 100, cx + Math.cos(t) * rx, cy + Math.sin(t) * ry] })
    const id = `pl${i}`
    css.push(`@keyframes ${id}{${pts.map(([q, x, y]) => `${pc(q)}{transform:translate(${f(x)}px,${f(y)}px)}`).join('')}}.${id}{animation:${id} ${period}s linear infinite}`)
    const ic = o.langIcons !== false && langIcon(l)
    const planet = ic ? `<circle r="${f(r + 5)}" class="tile" stroke-width="1"/>${brand(ic, -r, -r, Math.round(r * 2))}` : `<circle r="${f(r)}" fill="${langColor(l)}"/>`
    body.push(`<g class="${id}"><g>${planet}<text y="${f(r + 18)}" text-anchor="middle" class="fg" font-size="11" font-weight="700">${esc(l)}</text><text y="${f(r + 31)}" text-anchor="middle" class="muted" font-size="10">${pct.toFixed(0)}%</text></g></g>`)
  })
  const fc = face(o.style, { seed: p.login, x: cx - 55, y: cy - 60, size: 110, mood: o.mood, dur: 12, options: o.options, looks: [[0, -0.8, 0.2], [25, 0, 0.5], [50, 0.8, 0.2], [75, 0, -0.4], [100, -0.8, 0.2]] })
  css.push(fc.css); body.push(`<circle cx="${f(cx)}" cy="${f(cy - 5)}" r="68" class="acc" opacity=".1"/>` + fc.svg)
  if (!langs.length) body.push(`<text x="${f(cx)}" y="${H - 20}" text-anchor="middle" class="muted" font-size="13">No languages yet</text>`)
  return card(W, H, `<title>${esc(p.name)}'s languages: ${langs.map((x) => x.l).join(', ')}</title>` + body.join('\n'), css.join('\n'), o)
}

/** Repos as a city skyline: building height from stars, windows flicker on, your character walks the street. */
export function skylineCard(p, o) {
  begin('sky' + p.login)
  const W = o.width, H = 270, ground = H - 46, css = [], body = []
  const repos = topRepos(p, o, Math.min(10, Math.max(3, Math.floor((W - 40) / 80))))
  const max = Math.max(1, ...repos.map((r) => r.stars))
  body.push(`<text x="24" y="38" class="fg" font-size="18" font-weight="800">${esc(o.skylineTitle || `${p.name.split(' ')[0]}'s city of code`)}</text><text x="${W - 24}" y="38" text-anchor="end" class="muted" font-size="12">taller = more stars</text>`)
  body.push(`<circle cx="${W / 2}" cy="74" r="16" fill="#ffd166" opacity=".85"/>`)
  const bw = Math.min(70, (W - 48) / repos.length - 10), gap = ((W - 48) - bw * repos.length) / Math.max(1, repos.length - 1)
  css.push('@keyframes rise{0%{transform:scaleY(0)}100%{transform:scaleY(1)}}.rise{transform:scaleY(0);transform-origin:50% 100%;animation:rise .8s cubic-bezier(.3,1.3,.5,1) forwards}')
  css.push('@keyframes win{0%,100%{opacity:.25}50%{opacity:1}}')
  repos.forEach((r, i) => {
    const h = 40 + (Math.log10(1 + r.stars) / Math.log10(1 + max)) * (ground - 118), x = 24 + i * (bw + gap), y = ground - h
    const c = r.language ? langColor(r.language) : '#9a93a8'
    let wins = ''
    for (let wy = y + 12; wy < ground - 14; wy += 14) for (let wx = x + 8; wx < x + bw - 10; wx += 13) {
      const d = ((wx * 7 + wy * 13) % 50) / 10
      wins += `<rect x="${f(wx)}" y="${f(wy)}" width="6" height="7" rx="1" fill="#fff6c2" style="animation:win ${f(2 + (d % 3))}s ${f(-d)}s ease-in-out infinite"/>`
    }
    body.push(`<g class="rise" style="animation-delay:${f(0.1 + i * 0.08)}s"><rect x="${f(x)}" y="${f(y)}" width="${f(bw)}" height="${f(h)}" rx="4" fill="${c}"/><rect x="${f(x)}" y="${f(y)}" width="${f(bw)}" height="${f(h)}" rx="4" fill="#000" opacity=".12"/>${wins}</g>`)
    body.push(`<text x="${f(x + bw / 2)}" y="${ground + 18}" text-anchor="middle" class="fg" font-size="10.5" font-weight="700">${esc(clip(r.name, Math.max(6, Math.floor(bw / 6))))}</text><text x="${f(x + bw / 2)}" y="${f(y - 6)}" text-anchor="middle" class="muted" font-size="10.5">★ ${short(r.stars)}</text>`)
  })
  body.push(`<rect x="0" y="${ground}" width="${W}" height="2" class="acc" opacity=".5"/>`)
  // the character strolls along the street and back
  const s = 40, dur = 16
  const fc = face(o.style, { seed: p.login, x: 0, y: 0, size: s, mood: o.mood, dur, options: o.options, looks: [[0, 0.8, -0.3], [48, 0.8, -0.3], [52, -0.8, -0.3], [98, -0.8, -0.3], [100, 0.8, -0.3]] })
  css.push(fc.css, `@keyframes walk{0%{transform:translate(10px,${ground - s + 1}px)}50%{transform:translate(${W - s - 10}px,${ground - s + 1}px)}100%{transform:translate(10px,${ground - s + 1}px)}}.walk{animation:walk ${dur}s ease-in-out infinite}@keyframes hop{0%,100%{transform:translateY(0)}50%{transform:translateY(-3px)}}.hop{animation:hop .45s ease-in-out infinite}`)
  body.push(`<g class="walk"><g class="hop">${fc.svg}</g></g>`)
  return card(W, H + 0, `<title>${esc(p.name)}'s repos as a skyline: ${repos.map((r) => r.name).join(', ')}</title>` + body.join('\n'), css.join('\n'), o)
}

/** A visitor interviews your character in speech bubbles. Uses the scene engine. */
export function chatCard(p, o) {
  const langs = topLangs(p, 3).map((x) => x.l), repo = topRepos(p, o, 1)[0]
  const q = (at, t) => ({ at, for: 2.2, who: 0, do: 'say', text: t }), a = (at, t, len = 2.6) => ({ at, for: len, who: 1, do: 'say', text: t })
  return renderScene({
    theme: o.theme, duration: 18, size: 96, gap: 220, width: o.width, title: o.chatTitle || `Ask ${p.name.split(' ')[0]} anything`,
    cast: [{ style: 'ghost', seed: 'visitor-' + p.login, name: 'Visitor' }, { style: o.style, seed: p.login, name: p.name.split(' ')[0], mood: o.mood, options: o.options }],
    beats: [
      q(0.3, 'Who are you? 👀'), a(2.6, clip(`I'm ${p.name}${p.location ? ' from ' + p.location : ''} 👋`, 40)),
      q(5.4, 'What do you build?'), a(7.7, clip(repo ? `${repo.name}, ★ ${short(repo.stars)} ✨` : 'Lots of small tools ✨', 40)),
      q(10.5, 'Favourite stack?'), a(12.8, clip(langs.length ? langs.join(', ') + ' 💜' : 'Whatever fits 💜', 40)),
      { at: 15.6, for: 2.2, who: 0, do: 'mood', mood: 'love' }, q(15.6, 'Following you now!'), { at: 15.6, for: 2.2, who: 1, do: 'mood', mood: 'love' },
    ],
  })
}

export const CARDS = {
  header: { label: 'Header', file: 'livatar-header.svg', render: headerCard },
  stats: { label: 'Stats', file: 'livatar-stats.svg', render: statsCard, half: true },
  langs: { label: 'Languages', file: 'livatar-languages.svg', render: langsCard, half: true },
  repos: { label: 'Top repos', file: 'livatar-repos.svg', render: reposCard },
  socials: { label: 'Socials', file: 'livatar-socials.svg', render: socialsCard },
  footer: { label: 'Footer', file: 'livatar-footer.svg', render: footerCard },
  terminal: { label: 'Terminal', file: 'livatar-terminal.svg', render: terminalCard },
  rpg: { label: 'RPG sheet', file: 'livatar-rpg.svg', render: rpgCard },
  orbit: { label: 'Orbit', file: 'livatar-orbit.svg', render: orbitCard },
  skyline: { label: 'Skyline', file: 'livatar-skyline.svg', render: skylineCard },
  chat: { label: 'Chat', file: 'livatar-chat.svg', render: chatCard },
}

/** One-click card sets. Order = order on the page and in the README. */
export const TEMPLATES = {
  Classic: { desc: 'Header, stats, languages, repos', cards: ['header', 'stats', 'langs', 'repos', 'socials', 'footer'] },
  Hacker: { desc: 'Terminal session + city of repos', cards: ['terminal', 'skyline', 'socials'], look: { theme: 'dark', accent: '#1f9d55' } },
  'RPG hero': { desc: 'Character sheet, levels and loot', cards: ['rpg', 'repos', 'footer'], look: { accent: '#e8743b' } },
  Space: { desc: 'Languages orbit around you', cards: ['header', 'orbit', 'stats', 'socials'], look: { accent: '#2f81f7' } },
  Chatty: { desc: 'A visitor interviews you', cards: ['chat', 'stats', 'langs', 'socials'], look: { accent: '#d63384' } },
  City: { desc: 'Repos become a skyline', cards: ['header', 'skyline', 'langs', 'footer'], look: { accent: '#0aa5a5' } },
  Minimal: { desc: 'Just the header and socials', cards: ['header', 'socials'] },
  Everything: { desc: 'Every card', cards: ['header', 'terminal', 'rpg', 'stats', 'langs', 'orbit', 'skyline', 'repos', 'chat', 'socials', 'footer'] },
}

/** The profile README.md that shows the chosen cards. */
export function profileReadme(p, o, on, dir = 'assets', order = Object.keys(CARDS)) {
  const img = (k, w = '100%') => `<img src="${dir}/${CARDS[k].file}" alt="${esc(CARDS[k].label)} for ${esc(p.name)}" width="${w}">`
  const keys = order.filter((k) => on[k] && CARDS[k])
  const out = []
  for (const k of keys) {
    if (k === 'langs' && keys.includes('stats') && o.half) continue // printed with stats
    if (k === 'stats' && keys.includes('langs') && o.half) { out.push(`<p align="center">\n  ${img('stats', '49%')}\n  ${img('langs', '49%')}\n</p>`); continue }
    if (k === 'socials') {
      const links = socialLinks(p, o)
      const href = (l) => l.icon === 'github' ? `https://github.com/${p.login}` : l.icon === 'x' && p.twitter ? `https://x.com/${p.twitter}` : l.url || (p.blog && !/^https?:/.test(p.blog) ? 'https://' + p.blog : p.blog) || '#'
      out.push(`<p align="center">\n  ${img('socials')}\n  <br>\n  ${links.map((l) => `<a href="${esc(href(l))}">${esc(l.text || l.icon)}</a>`).join(' · ')}\n</p>`)
      continue
    }
    out.push(`<p align="center">\n  ${img(k)}\n</p>`)
  }
  out.push(`<sub>Animated cards made with <a href="https://nuhmanpk.github.io/livatar/readme/">livatar README studio</a>.</sub>`)
  return out.join('\n\n') + '\n'
}
