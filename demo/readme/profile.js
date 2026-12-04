// GitHub profile README kit: turns a GitHub user's public data into a set of animated SVG cards
// (header, stats, languages, repos, streak, stack, badges…). Like engine.js, every movement is CSS,
// so the files work as README images. Requests happen only in fetchProfile().
import { renderScene, begin, doc, esc, f, pc, themeCss, face, credit, ICONS } from './engine.js'
import { icon } from '../../dist/icons.js'

// ---------- data ----------

export const DEFAULT_LOGIN = 'nuhmanpk'
const CACHE_MS = 60 * 60 * 1000 // GitHub allows ~60 anonymous lookups an hour: reuse a result for an hour

const GQL = `query($login:String!){user(login:$login){contributionsCollection{totalCommitContributions totalPullRequestContributions totalIssueContributions totalPullRequestReviewContributions contributionCalendar{totalContributions weeks{contributionDays{date contributionCount}}}}}}`

/**
 * Load a user's public profile, repos and recent public events from the GitHub REST API.
 * With a token (the GitHub Action passes one) it also reads the real contribution calendar (GraphQL).
 * err.manual = true when the lookup was blocked or rate limited, so the page can offer manual entry.
 */
export async function fetchProfile(login, token) {
  login = login.trim().replace(/^@/, '').replace(/^https?:\/\/github\.com\//, '').replace(/\/.*$/, '')
  const key = 'livatar-gh2:' + login.toLowerCase()
  try { const c = JSON.parse(localStorage.getItem(key)); if (c && Date.now() - c.at < CACHE_MS) return c.data } catch {}
  const headers = { Accept: 'application/vnd.github+json', ...(token ? { Authorization: `Bearer ${token}` } : null) }
  const blocked = () => Object.assign(new Error('GitHub is limiting lookups right now (about 60 an hour). Enter your details manually below, or try again later.'), { manual: true })
  const get = async (path) => {
    let r
    try { r = await fetch('https://api.github.com' + path, { headers }) } catch { throw Object.assign(new Error("Couldn't reach GitHub (offline or blocked). Enter your details manually below."), { manual: true }) }
    if (r.status === 404) throw new Error(`No GitHub user called "${login}". Check the spelling.`)
    if (r.status === 403 || r.status === 429) throw blocked()
    if (!r.ok) throw Object.assign(new Error(`GitHub answered ${r.status}. Enter your details manually below.`), { manual: true })
    return r.json()
  }
  const u = encodeURIComponent(login)
  const [user, repos] = await Promise.all([get(`/users/${u}`), get(`/users/${u}/repos?per_page=100&sort=pushed`)])
  const events = await get(`/users/${u}/events/public?per_page=100`).catch(() => [])
  let cal = null
  if (token) {
    try {
      const r = await fetch('https://api.github.com/graphql', { method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify({ query: GQL, variables: { login } }) })
      cal = (await r.json())?.data?.user?.contributionsCollection ?? null
    } catch {}
  }
  const data = toProfile(user, repos, Array.isArray(events) ? events : [], cal)
  try { localStorage.setItem(key, JSON.stringify({ at: Date.now(), data })) } catch {}
  return data
}

/** Recent activity from public events (about 90 days), or the full-year calendar when available. */
export function toActivity(events = [], cal = null) {
  const days = {}, recent = []
  let commits = 0, prs = 0, issues = 0, releases = 0, reviews = 0
  for (const e of events) {
    const d = e.created_at?.slice(0, 10); if (!d) continue
    const repo = (e.repo?.name ?? '').split('/').pop(), pl = e.payload ?? {}
    let n = 1
    if (e.type === 'PushEvent') { n = pl.size ?? pl.distinct_size ?? 1; commits += n }
    else if (e.type === 'PullRequestEvent') {
      if (pl.action === 'opened') { prs++; recent.push({ kind: 'pr', at: d, text: `Opened PR #${pl.number ?? pl.pull_request?.number ?? ''} in ${repo}`, title: pl.pull_request?.title || '' }) }
      else if (pl.action === 'closed' && pl.pull_request?.merged) recent.push({ kind: 'merged', at: d, text: `Merged PR #${pl.number ?? ''} in ${repo}`, title: pl.pull_request?.title || '' })
    } else if (e.type === 'IssuesEvent') { if (pl.action === 'opened') { issues++; recent.push({ kind: 'issue', at: d, text: `Opened issue in ${repo}`, title: pl.issue?.title || '' }) } }
    else if (e.type === 'ReleaseEvent') { releases++; recent.push({ kind: 'release', at: d, text: `Released ${pl.release?.tag_name || 'a new version'} of ${repo}`, title: pl.release?.name || '' }) }
    else if (e.type === 'CreateEvent' && pl.ref_type === 'repository') recent.push({ kind: 'repo', at: d, text: `Created ${repo}`, title: pl.description || '' })
    else if (e.type === 'PullRequestReviewEvent') reviews++
    else if (e.type === 'WatchEvent') recent.push({ kind: 'star', at: d, text: `Starred ${repo}`, title: '' })
    days[d] = (days[d] ?? 0) + n
  }
  if (cal) {
    const yd = {}
    for (const w of cal.contributionCalendar?.weeks ?? []) for (const x of w.contributionDays) if (x.contributionCount) yd[x.date] = x.contributionCount
    return { source: 'year', days: yd, recent: recent.slice(0, 12), commits: cal.totalCommitContributions ?? commits, prs: cal.totalPullRequestContributions ?? prs, issues: cal.totalIssueContributions ?? issues, reviews: cal.totalPullRequestReviewContributions ?? reviews, releases, total: cal.contributionCalendar?.totalContributions }
  }
  return { source: 'recent', days, recent: recent.slice(0, 12), commits, prs, issues, releases, reviews }
}

/** Keep only what the cards need (also the shape of the demo data). */
export function toProfile(user, repos, events = [], cal = null) {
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
    repos: repos.map((r) => ({ name: r.name, description: r.description || '', language: r.language || '', stars: r.stargazers_count ?? 0, forks: r.forks_count ?? 0, fork: !!r.fork, archived: !!r.archived, pushed: r.pushed_at || '' })),
    activity: toActivity(events, cal),
  }
}

// demo data: a made-up person, with a deterministic year of contributions
const demoDays = () => {
  const out = {}, now = new Date(); now.setUTCHours(0, 0, 0, 0)
  let s = 7
  for (let i = 0; i < 365; i++) {
    s = (s * 1103515245 + 12345) & 0x7fffffff
    const d = new Date(now - i * 864e5), wk = d.getUTCDay() % 6 === 0
    const r = (s % 100) / 100
    if (i < 6 || r > (wk ? 0.7 : 0.25)) out[d.toISOString().slice(0, 10)] = 1 + (s % 9)
  }
  return out
}
export const DEMO = toProfile(
  { login: 'octo-ada', name: 'Ada Lovelace', bio: 'Building tiny tools with big smiles. Open source, animation and design systems.', location: 'London', company: '@analytical-engine', blog: 'https://ada.dev', twitter_username: 'ada', followers: 1284, following: 87, public_repos: 42, created_at: '2016-03-10T00:00:00Z' },
  [
    ['livatar', 'Tiny animated SVG avatars that follow your cursor', 'TypeScript', 2140, 96, 900, 1],
    ['tiny-charts', 'Charts in 2 KB, no dependencies', 'JavaScript', 812, 40, 400, 5],
    ['ferris-cli', 'A friendly CLI for everyday chores', 'Rust', 455, 21, 600, 12],
    ['notebook', 'Notes on numbers, music and machines', 'Python', 230, 18, 300, 30],
    ['dotfiles', 'My shell, editor and terminal setup', 'Shell', 120, 30, 50, 3],
    ['gopher-api', 'Small HTTP service template', 'Go', 96, 12, 200, 60],
    ['pixel-ui', 'Pixel-art UI kit for the web', 'CSS', 74, 5, 150, 90],
  ].map(([name, description, language, stargazers_count, forks_count, size, ago]) => ({ name, description, language, stargazers_count, forks_count, size, pushed_at: new Date(Date.now() - ago * 864e5).toISOString() }))
)
DEMO.activity = {
  source: 'year', days: demoDays(), commits: 1240, prs: 86, issues: 41, reviews: 64, releases: 9,
  recent: [
    { kind: 'release', text: 'Released v2.1.0 of livatar', title: 'Moods, gear and a README studio' },
    { kind: 'merged', text: 'Merged PR #128 in livatar', title: 'Add streak card' },
    { kind: 'pr', text: 'Opened PR #42 in tiny-charts', title: 'Donut charts in 300 bytes' },
    { kind: 'issue', text: 'Opened issue in ferris-cli', title: 'Windows path bug' },
    { kind: 'repo', text: 'Created pixel-ui', title: 'Pixel-art UI kit' },
  ],
}

// ---------- helpers ----------

const LANG_COLORS = { JavaScript: '#f1e05a', TypeScript: '#3178c6', Python: '#3572A5', Java: '#b07219', Go: '#00ADD8', Rust: '#dea584', 'C++': '#f34b7d', C: '#555555', 'C#': '#178600', Ruby: '#701516', PHP: '#4F5D95', Swift: '#F05138', Kotlin: '#A97BFF', Dart: '#00B4AB', HTML: '#e34c26', CSS: '#663399', SCSS: '#c6538c', Shell: '#89e051', Vue: '#41b883', Svelte: '#ff3e00', Lua: '#000080', Elixir: '#6e4a7e', Haskell: '#5e5086', Scala: '#c22d40', R: '#198CE7', 'Jupyter Notebook': '#DA5B0B', Zig: '#ec915c', Nix: '#7e7eff', Astro: '#ff5a03', MDX: '#fcb32c', Dockerfile: '#384d54', Clojure: '#db5855', OCaml: '#ef7a08', Julia: '#a270ba', Perl: '#0298c3', Solidity: '#AA6746', Elm: '#60B5CC', 'Objective-C': '#438eff', Makefile: '#427819', TeX: '#3D6117' }
const langColor = (l) => LANG_COLORS[l] ?? `hsl(${[...l].reduce((a, c) => a + c.charCodeAt(0) * 37, 0) % 360} 55% 55%)`
const short = (n) => (n >= 1e6 ? (n / 1e6).toFixed(1).replace(/\.0$/, '') + 'M' : n >= 1e4 ? Math.round(n / 1e3) + 'k' : n >= 1e3 ? (n / 1e3).toFixed(1).replace(/\.0$/, '') + 'k' : String(n ?? 0))
const clip = (s, n) => ([...String(s)].length > n ? [...String(s)].slice(0, Math.max(1, n - 1)).join('').trimEnd() + '…' : String(s))
/** Split text into at most `lines` lines of about `n` characters. */
const wrap = (s, n, lines) => {
  const out = [''], words = String(s).split(/\s+/)
  for (const w of words) {
    if ((out.at(-1) + ' ' + w).trim().length > n) { if (out.length === lines) { out[lines - 1] = clip(out[lines - 1] + ' ' + w, n); return out } out.push(w) } else out[out.length - 1] = (out.at(-1) + ' ' + w).trim()
  }
  return out.filter(Boolean)
}
const yearsSince = (iso) => (iso ? Math.max(0, Math.floor((Date.now() - new Date(iso)) / 3.15576e10)) : 0)
const fmtDate = (k) => new Date(k + 'T00:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
const fmtShort = (k) => new Date(k + 'T00:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
const dayKey = (d) => d.toISOString().slice(0, 10)
const act = (p) => p.activity ?? { source: 'recent', days: {}, recent: [], commits: 0, prs: 0, issues: 0, releases: 0, reviews: 0 }

/** Current and longest streak, with their date ranges, from a { 'YYYY-MM-DD': count } map. */
export function streaks(days) {
  const today = new Date(); today.setUTCHours(0, 0, 0, 0)
  const d = new Date(today)
  if (!days[dayKey(d)]) d.setUTCDate(d.getUTCDate() - 1) // today isn't over yet
  let cur = 0, curEnd = dayKey(d), curStart = curEnd
  while (days[dayKey(d)]) { cur++; curStart = dayKey(d); d.setUTCDate(d.getUTCDate() - 1) }
  const keys = Object.keys(days).filter((k) => days[k] > 0).sort()
  let best = 0, bestS = null, bestE = null, run = 0, runS = null, prev = null
  for (const k of keys) {
    const t = Date.parse(k)
    if (prev != null && t - prev === 864e5) run++; else { run = 1; runS = k }
    if (run > best) { best = run; bestS = runS; bestE = k }
    prev = t
  }
  const total = Object.values(days).reduce((a, b) => a + b, 0)
  return { cur, curStart: cur ? curStart : null, curEnd: cur ? curEnd : null, best, bestS, bestE, total, first: keys[0] ?? null, activeDays: keys.length }
}

// small original glyphs drawn on a 16×16 grid, filled with currentColor via class
const GLYPH = {
  star: 'M8 1.5l1.9 4 4.4.5-3.3 3 .9 4.4L8 11.2 4.1 13.4 5 9 1.7 6l4.4-.5z',
  repo: 'M3 2.5h8.5a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4.5A1.5 1.5 0 0 1 3 12V2.5zm1.5 1V11h6.5V3.5zM4.5 12.5h6.5',
  people: 'M5.5 7.5a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5zm5.5.5a2 2 0 1 1 0-4 2 2 0 0 1 0 4zM1 13.5c0-2.5 2-4 4.5-4s4.5 1.5 4.5 4zm10.5 0c0-1.2-.4-2.3-1.1-3.1.4-.1.7-.1 1.1-.1 2 0 3.5 1.2 3.5 3.2z',
  eye: 'M8 3.5c3.2 0 5.6 2.2 6.5 4.5-.9 2.3-3.3 4.5-6.5 4.5S2.4 10.3 1.5 8C2.4 5.7 4.8 3.5 8 3.5zm0 2a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z',
  fork: 'M4 1.5a2 2 0 0 1 .9 3.8V6c0 .6.4 1 1 1h4.2c.6 0 1-.4 1-1v-.7a2 2 0 1 1 1.8 0V6c0 1.6-1.2 2.8-2.8 2.8H8.9v1.9a2 2 0 1 1-1.8 0V8.8H5.9C4.3 8.8 3.1 7.6 3.1 6v-.7A2 2 0 0 1 4 1.5z',
  cake: 'M3 8h10v6H3zM2 14h12M5 8V6m3 2V5.5M11 8V6M5 4.5v.01M8 3.5v.01M11 4.5v.01',
  pin: 'M8 1.5a4.5 4.5 0 0 1 4.5 4.5c0 3.3-4.5 8.5-4.5 8.5S3.5 9.3 3.5 6A4.5 4.5 0 0 1 8 1.5zm0 3a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z',
  commit: 'M8 5.3a2.7 2.7 0 1 1 0 5.4 2.7 2.7 0 0 1 0-5.4zM1 8h4.3m5.4 0H15',
  pr: 'M4 3v10M12 13V7.5C12 5.6 10.9 4.5 9 4.5H7.5M9.3 2.7 7.5 4.5l1.8 1.8M4 3a.1.1 0 0 1 0 .01M12 13a.1.1 0 0 1 0 .01',
  issue: 'M8 1.5a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13zm0 1.6a4.9 4.9 0 1 0 0 9.8 4.9 4.9 0 0 0 0-9.8zM8 6.4a1.6 1.6 0 1 1 0 3.2 1.6 1.6 0 0 1 0-3.2z',
  flame: 'M8 1.2c.6 2.2 3.8 3.9 3.8 7.4A3.8 3.8 0 0 1 8 12.5a3.8 3.8 0 0 1-3.8-3.9c0-1.6.8-2.6 1.6-3.4.2 1.2.8 1.9 1.6 2.2C7.1 5.5 7.3 3.3 8 1.2z',
}
const STROKED = new Set(['repo', 'cake', 'commit', 'pr'])
const glyph = (k, x, y, s, cls = 'acc') => `<svg x="${f(x)}" y="${f(y)}" width="${s}" height="${s}" viewBox="0 0 16 16"><path d="${GLYPH[k]}" ${STROKED.has(k) ? `class="${cls}-s" fill="none" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"` : `class="${cls}" fill-rule="evenodd"`}/></svg>`
/** A brand icon (livatar/icons) positioned at x,y. */
const brand = (name, x, y, s, animation = 'none') => {
  if (!ICONS[name]) return ''
  return icon(name, { size: s, animation }).replace(/^<svg([^>]*?)width="\d+" height="\d+"/, `<svg$1x="${f(x)}" y="${f(y)}" width="${s}" height="${s}"`)
}
export const langIcon = (l) => {
  const k = l.toLowerCase().replace(/\+\+/g, 'plusplus').replace(/#/g, 'sharp').replace(/[^a-z0-9]/g, '')
  return ICONS[k] ? k : k === 'shell' && ICONS.gnubash ? 'gnubash' : k === 'jupyternotebook' && ICONS.jupyter ? 'jupyter' : k === 'css' && ICONS.css3 ? 'css3' : k === 'html' && ICONS.html5 ? 'html5' : null
}
/** visible during windows, hidden otherwise (keyframed opacity) */
const fade = (cls, dur, windows, edge = 1.5) => {
  const pts = [[0, 0], [100, 0]]
  for (const [a, b] of windows) pts.push([a - edge, 0], [a, 1], [b, 1], [b + edge, 0])
  pts.sort((x, y) => x[0] - y[0])
  return `@keyframes ${cls}{${pts.map(([p, v]) => `${pc(Math.max(0, Math.min(100, p)))}{opacity:${v}}`).join('')}}.${cls}{opacity:0;animation:${cls} ${dur}s linear infinite}`
}

/** Card frame + theme + credit. o = { theme, accent, credit }. */
export const FRAMES = ['rounded', 'soft', 'sharp', 'gradient', 'outline', 'glow', 'none']
export const FONTS = ['system', 'rounded', 'mono', 'serif']
const FONT_CSS = { rounded: 'text{font-family:ui-rounded,"SF Pro Rounded","Nunito","Varela Round",system-ui,sans-serif}', mono: 'text{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;letter-spacing:-.02em}', serif: 'text{font-family:ui-serif,Georgia,"Times New Roman",serif}' }
const card = (W, H, body, css, o, desc = '') => {
  const a = o.accent || '#7f5af0', fr = o.frame || 'rounded'
  const rx = fr === 'sharp' ? 4 : fr === 'soft' ? 28 : 18
  const edge = (cls, extra = '') => `<rect x=".75" y=".75" width="${W - 1.5}" height="${H - 1.5}" rx="${rx}" fill="none" ${cls} stroke-width="1.5"${extra}/>`
  const bg = o.theme === 'transparent' || fr === 'none' ? ''
    : fr === 'outline' ? edge(`stroke="${a}"`, ' stroke-dasharray="6 5"')
    : fr === 'gradient' ? `<defs><linearGradient id="cg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}" stop-opacity=".2"/><stop offset=".6" stop-color="${a}" stop-opacity="0"/></linearGradient></defs><rect width="${W}" height="${H}" rx="${rx}" class="bg"/><rect width="${W}" height="${H}" rx="${rx}" fill="url(#cg)"/>${edge('class="line"')}`
    : fr === 'glow' ? `<rect width="${W}" height="${H}" rx="${rx}" class="bg"/>${edge(`stroke="${a}"`, ' stroke-opacity=".7"')}<rect x="4" y="4" width="${W - 8}" height="${H - 8}" rx="${rx - 3}" fill="none" stroke="${a}" stroke-opacity=".18" stroke-width="6"/>`
    : `<rect width="${W}" height="${H}" rx="${rx}" class="bg"/>${edge('class="line"')}`
  css = css + (FONT_CSS[o.font] ?? '')
  const light = `.acc{fill:${a}}.acc-s{stroke:${a}}.muted-s{stroke:#6b6478}.track{fill:#f1ece4}.track-s{stroke:#ece6dc}.tile{fill:#ffffff;stroke:#ece6dc}`
  const dark = `.acc{fill:${a}}.acc-s{stroke:${a}}.muted-s{stroke:#a39db3}.track{fill:#2b2738}.track-s{stroke:#2b2738}.tile{fill:#1d1a28;stroke:#2b2738}`
  const once = `@keyframes pop{0%{opacity:0;transform:translateY(8px) scale(.96)}100%{opacity:1;transform:none}}.pop{opacity:0;animation:pop .55s cubic-bezier(.3,1.4,.5,1) forwards}`
  // the <title> is the short name, <desc> the full story for screen readers
  const withDesc = desc ? body.replace(/(<title>[\s\S]*?<\/title>)/, `$1<desc>${esc(desc)}</desc>`) : body
  return doc(W, H, bg + withDesc + credit(W, H, o.credit, o.creditFill), once + '\n' + css, themeCss(o.theme === 'transparent' ? 'auto' : o.theme, light, dark))
}
const delay = (s) => `style="animation-delay:${f(s)}s"`
const heading = (t, x = 20) => `<text x="${x}" y="38" class="fg" font-size="18" font-weight="800">${esc(t)}</text>`

/** A circle as a path starting at 12 o'clock, clockwise (dash animations need no rotate()). */
const ringPath = (cx, cy, r) => `M${f(cx)} ${f(cy - r)}a${r} ${r} 0 1 1 0 ${2 * r}a${r} ${r} 0 1 1 0 ${-2 * r}`

// ---------- per-card options ----------
// [key, label, type ('select' | 'text' | 'check' | 'mood' | 'style'), choices, default]
const SEASONS = ['none', 'auto', 'snow', 'spooky', 'hearts', 'leaves', 'confetti', 'stars']
export const CARD_OPTIONS = {
  header: [['title', 'Greeting', 'text', null, ''], ['size', 'Character size', 'select', ['small', 'medium', 'large'], 'medium'], ['meta', 'Location, company, years', 'check', null, true], ['bio', 'Bio', 'check', null, true], ['season', 'Season effect', 'select', SEASONS, 'none']],
  stats: [['title', 'Title', 'text', null, 'GitHub stats'], ['set', 'Numbers', 'select', ['activity', 'classic', 'reach', 'code', 'social', 'custom'], 'activity'], ['pick', 'Custom numbers (with "custom"): ' + 'stars, commits, prs, issues, reviews, releases, followers, following, repos, forks, years, streak, best, days, langs', 'text', null, 'stars, commits, prs, streak, followers, langs'], ['layout', 'Layout', 'select', ['tiles', 'row', 'big'], 'tiles'], ['character', 'Character', 'check', null, true]],
  spotlight: [['repo', 'Repo (blank = most starred)', 'text', null, ''], ['tagline', 'Tagline (blank = description)', 'text', null, ''], ['character', 'Repo character', 'select', ['yours', 'repo'], 'repo']],
  quote: [['quotes', 'Lines (separate with |)', 'text', null, 'Talk is cheap. Show me the code. | Ship small, ship often 🚀 | Be kind, write docs 💜'], ['title', 'Title', 'text', null, ''], ['size', 'Character size', 'select', ['small', 'medium', 'large'], 'medium']],
  goals: [['title', 'Title', 'text', null, 'Goals'], ['g1', 'Goal 1 (stat target label)', 'text', null, 'stars 1000 Reach 1k stars'], ['g2', 'Goal 2', 'text', null, 'followers 500 500 followers'], ['g3', 'Goal 3', 'text', null, 'best 30 30-day streak'], ['g4', 'Goal 4', 'text', null, '']],
  langs: [['title', 'Title', 'text', null, 'Most used languages'], ['layout', 'Layout', 'select', ['bar', 'donut', 'list'], 'bar'], ['count', 'Languages', 'select', ['3', '4', '6', '8', '10'], '6'], ['icons', 'Language logos', 'check', null, true], ['character', 'Character', 'check', null, true]],
  repos: [['title', 'Title', 'text', null, ''], ['sort', 'Sort by', 'select', ['stars', 'forks', 'recent', 'name'], 'stars'], ['count', 'How many', 'select', ['2', '4', '6', '8'], '4'], ['cols', 'Columns', 'select', ['auto', '1', '2', '3'], 'auto'], ['character', 'Repo characters', 'check', null, true], ['desc', 'Descriptions', 'check', null, true]],
  streak: [['title', 'Title', 'text', null, 'Contribution streak'], ['layout', 'Layout', 'select', ['classic', 'snake', 'both'], 'classic'], ['ring', 'Inside the ring', 'select', ['character', 'number'], 'character'], ['weeks', 'Weeks in the grid', 'select', ['auto', '13', '26', '52'], 'auto']],
  currently: [['title', 'Title', 'text', null, 'Currently'], ['work', '🛠 Working on', 'text', null, 'livatar README studio'], ['workMood', 'Mood while working', 'mood', null, 'happy'], ['learn', '📚 Learning', 'text', null, 'Rust and WebGPU'], ['learnMood', 'Mood while learning', 'mood', null, 'surprised'], ['listen', '🎧 Listening to', 'text', null, 'Lo-fi beats'], ['listenMood', 'Mood while listening', 'mood', null, 'love'], ['extra', '✨ Anything else', 'text', null, ''], ['extraMood', 'Mood for that', 'mood', null, 'cool']],
  activity: [['title', 'Title', 'text', null, 'Recent activity'], ['count', 'Items', 'select', ['3', '5', '8'], '5'], ['kinds', 'Show', 'select', ['all', 'prs + releases', 'prs', 'releases', 'repos'], 'all']],
  stack: [['title', 'Title', 'text', null, 'My tech stack'], ['tools', 'Tools (icon names, comma separated; blank = your languages)', 'text', null, ''], ['rings', 'Rings', 'select', ['1', '2'], '2'], ['labels', 'Tool names', 'check', null, false], ['speed', 'Speed', 'select', ['slow', 'normal', 'fast'], 'normal']],
  links: [['title', 'Title', 'text', null, 'Find me here'], ['pointer', 'Pointer', 'select', ['cursor', 'arrow', 'none'], 'cursor'], ['labels', 'Labels', 'check', null, true]],
  visitors: [['text', 'Sign text', 'text', null, 'Thanks for visiting!'], ['count', 'Number on the sign (optional)', 'text', null, ''], ['live', 'Live view counter under the card', 'check', null, true]],
  achievements: [['title', 'Title', 'text', null, 'Achievements'], ['locked', 'Show locked badges', 'check', null, true], ['look', 'Look', 'select', ['rpg', 'minimal'], 'rpg']],
  wrapped: [['year', 'Year (blank = this year)', 'text', null, ''], ['look', 'Look', 'select', ['bold', 'soft', 'plain'], 'bold'], ['slides', 'Slides', 'select', ['all', 'short'], 'all'], ['pace', 'Seconds per slide', 'select', ['2', '3', '4'], '3'], ['outro', 'Last slide text', 'text', null, 'See you next year ✨'], ['season', 'Season effect', 'select', SEASONS, 'auto']],
  orbit: [['title', 'Title', 'text', null, 'My universe'], ['layout', 'Orbits', 'select', ['rings', 'single', 'flat'], 'rings'], ['count', 'Planets', 'select', ['3', '4', '5', '6', '8'], '6'], ['labels', 'Labels', 'select', ['name + %', 'name', 'none'], 'name + %'], ['speed', 'Speed', 'select', ['slow', 'normal', 'fast'], 'normal'], ['stars', 'Twinkling stars', 'check', null, true]],
  skyline: [['title', 'Title', 'text', null, ''], ['count', 'Buildings', 'select', ['auto', '4', '6', '8', '10'], 'auto'], ['by', 'Height from', 'select', ['stars', 'forks'], 'stars'], ['sky', 'Sky', 'select', ['day', 'sunset', 'night'], 'day']],
  terminal: [['prompt', 'Window title', 'text', null, 'zsh — ~'], ['lines', 'Commands', 'select', ['all', 'short'], 'all']],
  rpg: [['klass', 'Class (blank = from your top language)', 'text', null, '']],
  chat: [['title', 'Title', 'text', null, ''], ['visitor', 'Visitor style', 'style', null, 'ghost']],
  socials: [['title', 'Title', 'text', null, "Let's connect"], ['line', 'Speech bubble', 'text', null, 'Say hi anywhere! 👋']],
  footer: [['title', 'Title', 'text', null, 'Thanks for visiting!'], ['line', 'Subtitle (blank = your name)', 'text', null, ''], ['crowd', 'Crowd size', 'select', ['auto', '3', '5', '7', '9'], 'auto']],
}
/** Card options with defaults filled in. */
export const cfg = (o, k) => ({ ...Object.fromEntries((CARD_OPTIONS[k] ?? []).map((x) => [x[0], x[4]])), ...(o.co?.[k] ?? {}) })

/** Falling/floating decorations for seasons. 'auto' picks one from the month. */
function seasonFx(W, H, season) {
  if (season === 'auto') { const m = new Date().getUTCMonth(); season = m === 11 || m === 0 ? 'snow' : m === 1 ? 'hearts' : m === 9 ? 'spooky' : m === 10 ? 'leaves' : 'none' }
  if (!season || season === 'none') return { svg: '', css: '' }
  const G = { snow: ['❄', '❅', '•'], spooky: ['🎃', '👻', '🦇'], hearts: ['💜', '💖', '♥'], leaves: ['🍂', '🍁', '🍃'], confetti: ['■', '●', '▲'], stars: ['✦', '✧', '⋆'] }[season] ?? ['•']
  const cols = ['#7f5af0', '#2f81f7', '#e8743b', '#1f9d55', '#d63384', '#e3b341']
  const svg = [], n = Math.min(22, Math.round(W / 40))
  for (let i = 0; i < n; i++) {
    const x = ((i * 97.3) % (W - 20)) + 10, dur = 6 + (i % 5) * 1.3, d = -((i * 1.7) % dur), sz = 9 + (i % 3) * 3
    const fill = season === 'confetti' ? cols[i % cols.length] : season === 'snow' ? '#9ec5ff' : season === 'stars' ? '#e3b341' : null
    svg.push(`<text x="${f(x)}" y="0" font-size="${sz}" class="sfx${i % 3}" style="animation-duration:${f(dur)}s;animation-delay:${f(d)}s"${fill ? ` fill="${fill}"` : ''} opacity=".75">${G[i % G.length]}</text>`)
  }
  const css = [0, 1, 2].map((k) => `@keyframes sfx${k}{0%{transform:translate(0,-12px) rotate(0)}50%{transform:translate(${k * 6 - 6}px,${H / 2}px) rotate(${90 + k * 40}deg)}100%{transform:translate(${6 - k * 4}px,${H + 12}px) rotate(${200 + k * 60}deg)}}.sfx${k}{animation:sfx${k} 8s linear infinite}`).join('')
  return { svg: `<g aria-hidden="true">${svg.join('')}</g>`, css: css + '@media (prefers-reduced-motion: reduce){.sfx0,.sfx1,.sfx2{display:none}}' }
}

// ---------- cards ----------

/** Big greeting: your character + name + typed rotating roles + location/company + bio. */
export function headerCard(p, o) {
  begin('header' + p.login + JSON.stringify(o))
  const c = cfg(o, 'header')
  const fs = { small: 120, medium: 154, large: 184 }[c.size] ?? 154
  const W = o.width, H = Math.max(230, fs + 76), dur = Math.max(6, (o.roles.length || 1) * 3)
  const n = o.roles.length, css = [], body = []
  const tx = 44 + fs + 30, ty = 98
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
    body.push(`<g class="${id}${k ? ' rm-hide' : ''}"><rect x="${tx}" y="${ty}" width="${f(w)}" height="32" rx="16" class="acc" opacity=".12"/><rect x="${tx + 0.75}" y="${ty + 0.75}" width="${f(w - 1.5)}" height="30.5" rx="15.25" fill="none" class="acc-s" stroke-width="1.5"/><circle cx="${tx + 15}" cy="${ty + 16}" r="4" class="acc"/><text x="${tx + 26}" y="${ty + 21.5}" class="fg" font-size="15" font-weight="700">${esc(clip(role, Math.floor((W - tx - 60) / 8.6)))}</text></g>`)
  })
  if (n > 1) { const pills = body.splice(body.length - n, n); body.push(`<clipPath id="roc"><rect x="${tx - 4}" y="${ty - 2}" width="${W - tx}" height="36"/></clipPath><g clip-path="url(#roc)">${pills.join('')}</g>`) }
  const fy = (H - fs) / 2 - 4
  const fc = face(o.style, { seed: p.login, x: 44, y: fy, size: fs, mood: o.mood, dur, talk, options: o.options })
  css.push(fc.css)
  body.push(fc.svg)
  css.push(`@keyframes drift{0%,100%{transform:translate(0,0)}50%{transform:translate(4px,-6px)}}.drift{animation:drift 6s ease-in-out infinite}`)
  body.unshift(`<circle class="acc drift" cx="70" cy="${f(fy + 22)}" r="10" opacity=".18"/><circle class="acc drift" ${delay(-3)} cx="${44 + fs + 4}" cy="${f(fy + fs - 6)}" r="7" opacity=".22"/><circle class="acc" cx="${44 + fs / 2}" cy="${f(fy + fs / 2)}" r="${f(fs * 0.56)}" opacity=".08"/>`)
  const fx = seasonFx(W, H, c.season); css.push(fx.css); body.unshift(fx.svg)
  const greet = (c.title || o.greeting || "Hi, I'm {name} 👋").replace('{name}', p.name).replace('{login}', p.login)
  body.push(`<text x="${tx}" y="74" class="fg pop" font-size="34" font-weight="800" letter-spacing="-0.6">${esc(clip(greet, Math.floor((W - tx - 24) / 18)))}</text>`)
  const metaMax = W - tx - 24
  let mx = tx
  const meta = []
  if (c.meta) { if (p.location) meta.push(['pin', p.location]); if (p.company) meta.push(['people', p.company]); if (p.createdAt) meta.push(['cake', `${yearsSince(p.createdAt)}y on GitHub`]) }
  meta.forEach(([g, t], k) => {
    const tw = 22 + [...t].length * 7.4
    if (mx + tw - tx > metaMax) return
    body.push(`<g class="pop" ${delay(0.15 + k * 0.1)}>${glyph(g, mx, 150, 15, 'muted')}<text x="${f(mx + 20)}" y="162" class="muted" font-size="14">${esc(t)}</text></g>`)
    mx += tw + 14
  })
  if (c.bio) wrap(p.bio, Math.floor(metaMax / 7.6), 2).forEach((line, k) => body.push(`<text x="${tx}" y="${(meta.length ? 190 : 160) + k * 20}" class="fg pop" ${delay(0.35 + k * 0.1)} font-size="14.5">${esc(line)}</text>`))
  return card(W, H, `<title>${esc(greet)}</title>` + body.join('\n'), css.join('\n'), o, `${greet}. ${o.roles.length ? 'Roles: ' + o.roles.join(', ') + '. ' : ''}${p.bio || ''}`)
}

/** Every number a stats card can show: key → [glyph, value, label]. */
const STAT_DEFS = (p) => {
  const a = act(p), s = streaks(a.days)
  return {
    stars: ['star', short(p.stars), 'Stars'], commits: ['commit', short(a.commits), a.source === 'year' ? 'Commits' : 'Pushes'], prs: ['pr', short(a.prs), 'PRs'], issues: ['issue', short(a.issues), 'Issues'],
    reviews: ['eye', short(a.reviews ?? 0), 'Reviews'], releases: ['repo', short(a.releases ?? 0), 'Releases'], followers: ['people', short(p.followers), 'Followers'], following: ['eye', short(p.following), 'Following'],
    repos: ['repo', short(p.publicRepos), 'Repos'], forks: ['fork', short(p.forks), 'Forks'], years: ['cake', yearsSince(p.createdAt) + 'y', 'On GitHub'],
    streak: ['flame', String(s.cur), 'Day streak'], best: ['flame', String(s.best), 'Best streak'], days: ['cake', String(s.activeDays), 'Active days'], langs: ['pin', String(Object.keys(p.langs).length), 'Languages'],
  }
}
export const STAT_KEYS = Object.keys(STAT_DEFS({ langs: {}, repos: [] }))
const statList = (p, c) => {
  const D = STAT_DEFS(p)
  const sets = { activity: 'stars commits prs issues followers repos', classic: 'stars repos followers forks following years', reach: 'stars forks followers prs reviews years', code: 'commits prs issues reviews releases repos', social: 'followers following stars forks years langs' }
  const keys = c.set === 'custom' ? String(c.pick).split(/[\s,]+/) : (sets[c.set] ?? sets.activity).split(' ')
  return keys.map((k) => D[k.trim().toLowerCase()]).filter(Boolean).slice(0, 12)
}
/** Up to twelve stat tiles that pop in, watched by a small character. */
export function statsCard(p, o) {
  begin('stats' + p.login)
  const c = cfg(o, 'stats'), a = act(p)
  const W = o.half ? Math.round(o.width / 2 - 8) : o.width
  const yrs = yearsSince(p.createdAt) + 'y'
  const commitsLabel = a.source === 'year' ? 'Commits' : 'Pushes'
  const stats = statList(p, c)
  const n0 = stats.length
  const cols = c.layout === 'row' ? n0 : c.layout === 'big' ? (W < 600 ? 2 : 3) : (W < 600 ? 3 : Math.min(6, n0)), rows = Math.ceil(n0 / cols)
  const pad = 20, gap = 10, tw = (W - pad * 2 - gap * (cols - 1)) / cols, th = c.layout === 'big' ? 96 : c.layout === 'row' ? 64 : 72, top = 62
  const H = top + rows * th + (rows - 1) * gap + pad + 6
  const body = [heading(c.title)]
  stats.forEach(([g, v, l], i) => {
    const x = pad + (i % cols) * (tw + gap), y = top + Math.floor(i / cols) * (th + gap)
    if (c.layout === 'big') body.push(`<g class="pop" ${delay(0.1 + i * 0.09)}><rect x="${f(x)}" y="${y}" width="${f(tw)}" height="${th}" rx="14" class="tile" stroke-width="1.2"/>${glyph(g, x + tw / 2 - 9, y + 12, 18)}<text x="${f(x + tw / 2)}" y="${y + 62}" text-anchor="middle" class="fg" font-size="32" font-weight="900">${esc(v)}</text><text x="${f(x + tw / 2)}" y="${y + 84}" text-anchor="middle" class="muted" font-size="12" font-weight="600">${esc(l)}</text></g>`)
    else if (c.layout === 'row') body.push(`<g class="pop" ${delay(0.1 + i * 0.09)}>${i ? `<rect x="${f(x - gap / 2)}" y="${y + 10}" width="1" height="${th - 20}" class="track"/>` : ''}<text x="${f(x + tw / 2)}" y="${y + 30}" text-anchor="middle" class="fg" font-size="${tw < 70 ? 17 : 22}" font-weight="800">${esc(v)}</text><text x="${f(x + tw / 2)}" y="${y + 50}" text-anchor="middle" class="muted" font-size="11" font-weight="600">${esc(clip(l, Math.floor(tw / 6.5)))}</text></g>`)
    else body.push(`<g class="pop" ${delay(0.1 + i * 0.09)}><rect x="${f(x)}" y="${y}" width="${f(tw)}" height="${th}" rx="12" class="tile" stroke-width="1.2"/>${glyph(g, x + 12, y + 12, 16)}<text x="${f(x + 12)}" y="${y + 52}" class="fg" font-size="24" font-weight="800">${esc(v)}</text><text x="${f(x + tw - 10)}" y="${y + 25}" text-anchor="end" class="muted" font-size="11.5" font-weight="600">${esc(l)}</text></g>`)
  })
  let css = ''
  if (c.character) {
    const fc = face(o.style, { seed: p.login, x: W - pad - 44, y: 10, size: 44, mood: o.mood, dur: 9, options: o.options, looks: [[0, -0.6, 0.8], [40, -0.6, 0.8], [46, 0.2, 0.9], [80, 0.2, 0.9], [86, -0.6, 0.8], [100, -0.6, 0.8]] })
    body.push(fc.svg); css = fc.css
  }
  const sum = stats.map((s) => s[1] + ' ' + s[2]).join(', ')
  return card(W, H, `<title>${esc(p.name)}: ${sum}</title>` + body.join('\n'), css, o, `GitHub stats for ${p.name}: ${sum}.${a.source === 'recent' ? ' Activity numbers cover recent public events.' : ''}`)
}

/** Language share from your own repos: bar, donut or list. */
export function langsCard(p, o) {
  begin('langs' + p.login)
  const c = cfg(o, 'langs')
  const W = o.half ? Math.round(o.width / 2 - 8) : o.width
  const all = Object.entries(p.langs).sort((a, b) => b[1] - a[1])
  const total = all.reduce((a, [, v]) => a + v, 0) || 1
  const top = all.slice(0, +c.count || 6)
  const rest = all.slice(top.length).reduce((a, [, v]) => a + v, 0)
  if (rest) top.push(['Other', rest])
  const pad = 20, css = ['@keyframes grow{0%{transform:scaleX(0)}100%{transform:scaleX(1)}}.grow{transform:scaleX(0);transform-origin:0 50%;animation:grow .9s cubic-bezier(.5,0,.2,1) forwards}']
  const body = [heading(c.title)]
  const col = (l) => (l === 'Other' ? '#9a93a8' : langColor(l))
  const mark = (l, x, y) => { const ic = l !== 'Other' && c.icons && langIcon(l); return ic ? brand(ic, x, y - 13, 16) : `<circle cx="${f(x + 6)}" cy="${y - 5}" r="5" fill="${col(l)}"/>` }
  const pct = (v) => ((v / total) * 100).toFixed(1) + '%'
  let H
  if (c.layout === 'donut') {
    const r = 54, cx = pad + r + 10, cy = 62 + r + 6, C = 2 * Math.PI * r
    let off = 0
    css.push('@keyframes dn{0%{stroke-dashoffset:var(--o0)}100%{stroke-dashoffset:var(--o)}}')
    body.push(`<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" class="track-s" stroke-width="20"/>`)
    top.forEach(([l, v], i) => {
      const len = (v / total) * C
      body.push(`<path class="pop" ${delay(0.1 + i * 0.1)} d="${ringPath(cx, cy, r)}" fill="none" stroke="${col(l)}" stroke-width="20" stroke-dasharray="${f(Math.max(0, len - 1.5))} ${f(C)}" stroke-dashoffset="${f(-off)}"/>`)
      off += len
    })
    if (c.character) { const hole = face(o.style, { seed: p.login, x: cx - 30, y: cy - 30, size: 60, mood: 'happy', dur: 8, options: o.options }); css.push(hole.css); body.push(hole.svg) }
    const lx = cx + r + 34, rows = top.length, rowH = 22
    top.forEach(([l, v], i) => {
      const y = 70 + i * rowH
      body.push(`<g class="pop" ${delay(0.4 + i * 0.07)}>${mark(l, lx, y + 4)}<text x="${lx + 22}" y="${y + 4}" class="fg" font-size="13" font-weight="600">${esc(clip(l, 16))}</text><text x="${W - pad}" y="${y + 4}" text-anchor="end" class="muted" font-size="12.5">${pct(v)}</text></g>`)
    })
    H = Math.max(cy + r + 30, 70 + rows * rowH + 24)
  } else if (c.layout === 'list') {
    const rowH = 30, bx = pad + 140, bw = W - bx - pad - 56
    top.forEach(([l, v], i) => {
      const y = 70 + i * rowH
      body.push(`<g class="pop" ${delay(0.1 + i * 0.07)}>${mark(l, pad, y + 4)}<text x="${pad + 22}" y="${y + 4}" class="fg" font-size="13" font-weight="600">${esc(clip(l, 14))}</text><rect x="${bx}" y="${y - 6}" width="${f(bw)}" height="9" rx="4.5" class="track"/><rect class="grow" ${delay(0.3 + i * 0.1)} x="${bx}" y="${y - 6}" width="${f(Math.max(4, bw * (v / top[0][1])))}" height="9" rx="4.5" fill="${col(l)}"/><text x="${W - pad}" y="${y + 4}" text-anchor="end" class="muted" font-size="12.5">${pct(v)}</text></g>`)
    })
    H = 70 + top.length * rowH + 16
  } else {
    const bw = W - pad * 2, by = 62, cols = W < 600 ? 2 : 3, rowH = 26
    body.push(`<clipPath id="lbar"><rect x="${pad}" y="${by}" width="${bw}" height="12" rx="6"/></clipPath><rect x="${pad}" y="${by}" width="${bw}" height="12" rx="6" class="track"/>`)
    let x = pad
    const segs = top.map(([l, v], i) => { const w = (v / total) * bw, s = `<rect class="grow" ${delay(0.15 + i * 0.12)} x="${f(x)}" y="${by}" width="${f(w + 0.5)}" height="12" fill="${col(l)}"/>`; x += w; return s })
    body.push(`<g clip-path="url(#lbar)">${segs.join('')}</g>`)
    const cw = bw / cols
    top.forEach(([l, v], i) => {
      const lx = pad + (i % cols) * cw, ly = by + 40 + Math.floor(i / cols) * rowH
      body.push(`<g class="pop" ${delay(0.5 + i * 0.07)}>${mark(l, lx, ly)}<text x="${f(lx + 22)}" y="${ly}" class="fg" font-size="13" font-weight="600">${esc(clip(l, Math.max(6, Math.floor((cw - 80) / 7.5))))}</text><text x="${f(lx + cw - 12)}" y="${ly}" text-anchor="end" class="muted" font-size="12.5">${pct(v)}</text></g>`)
    })
    // side by side with the stats card: same height so the pair lines up
    H = Math.max(by + 14 + 22 + Math.ceil(top.length / cols) * rowH + pad, o.half && W < 600 ? 242 : 0)
  }
  if (!top.length) body.push(`<text x="${pad}" y="100" class="muted" font-size="13">No public code yet</text>`)
  if (c.character) {
    const fc = face(o.style, { seed: p.login, x: W - pad - 44, y: 10, size: 44, mood: 'happy', dur: 8, options: o.options, looks: [[0, -0.7, 0.9], [50, -0.2, 0.9], [100, -0.7, 0.9]] })
    body.push(fc.svg); css.push(fc.css)
  }
  const sum = top.map(([l, v]) => `${l} ${((v / total) * 100).toFixed(0)}%`).join(', ')
  return card(W, H, `<title>Languages: ${sum}</title>` + body.join('\n'), css.join('\n'), o, `Most used languages: ${sum}.`)
}

const pickRepos = (p, o, sort = 'stars') => {
  const list = p.repos.filter((r) => (o.includeForks || !r.fork) && !r.archived && !(o.hideRepos || []).includes(r.name))
  const by = { stars: (a, b) => b.stars - a.stars || b.forks - a.forks, forks: (a, b) => b.forks - a.forks || b.stars - a.stars, recent: (a, b) => String(b.pushed).localeCompare(String(a.pushed)), name: (a, b) => a.name.localeCompare(b.name) }
  return list.sort(by[sort] ?? by.stars)
}

/** Top repositories, each with its own little character. */
export function reposCard(p, o) {
  begin('repos' + p.login)
  const c = cfg(o, 'repos')
  const W = o.width
  const list = pickRepos(p, o, c.sort).slice(0, +c.count || 4)
  const cols = c.cols === 'auto' ? (W < 600 ? 1 : 2) : Math.max(1, Math.min(3, +c.cols))
  const pad = 20, gap = 12, cw = (W - pad * 2 - gap * (cols - 1)) / cols, ch = c.desc ? 112 : 78, top = 58
  const H = top + Math.max(1, Math.ceil(list.length / cols)) * (ch + gap) - gap + pad + 6
  const title = c.title || { stars: 'Top repositories', forks: 'Most forked', recent: 'Recently updated', name: 'Repositories' }[c.sort] || 'Top repositories'
  const css = [], body = [heading(title)]
  const ix = c.character ? 68 : 16
  list.forEach((r, i) => {
    const x = pad + (i % cols) * (cw + gap), y = top + Math.floor(i / cols) * (ch + gap)
    let fcs = ''
    if (c.character) { const fc = face(o.repoStyle || 'animal', { seed: r.name, x: x + 14, y: y + 14, size: 40, dur: 7 + (i % 3), mood: r.stars > 99 ? 'happy' : undefined }); css.push(fc.css); fcs = fc.svg }
    const desc = c.desc ? wrap(r.description || 'No description', Math.floor((cw - ix - 14) / 6.6), 2) : []
    const fy = y + ch - 16
    let foot = `<circle cx="${f(x + ix + 4)}" cy="${fy - 4}" r="5" fill="${r.language ? langColor(r.language) : '#9a93a8'}"/><text x="${f(x + ix + 14)}" y="${fy}" class="muted" font-size="12">${esc(clip(r.language || '—', 14))}</text>`
    const fx = x + ix + 14 + Math.max(40, [...clip(r.language || '—', 14)].length * 7) + 14
    foot += `${glyph('star', fx, fy - 13, 13, 'muted')}<text x="${f(fx + 17)}" y="${fy}" class="muted" font-size="12">${short(r.stars)}</text>`
    foot += `${glyph('fork', fx + 30 + short(r.stars).length * 7, fy - 13, 13, 'muted')}<text x="${f(fx + 47 + short(r.stars).length * 7)}" y="${fy}" class="muted" font-size="12">${short(r.forks)}</text>`
    body.push(`<g class="pop" ${delay(0.1 + i * 0.1)}><rect x="${f(x)}" y="${y}" width="${f(cw)}" height="${ch}" rx="14" class="tile" stroke-width="1.2"/>${fcs}<text x="${f(x + ix)}" y="${y + 30}" class="acc" font-size="15" font-weight="800">${esc(clip(r.name, Math.floor((cw - ix - 14) / 8.6)))}</text>${desc.map((d, k) => `<text x="${f(x + ix)}" y="${y + 52 + k * 17}" class="muted" font-size="12.5">${esc(d)}</text>`).join('')}${foot}</g>`)
  })
  if (!list.length) body.push(`<text x="${pad}" y="${top + 30}" class="muted" font-size="13">No public repositories yet</text>`)
  return card(W, H, `<title>${esc(title)}: ${list.map((r) => r.name).join(', ')}</title>` + body.join('\n'), css.join('\n'), o, `${title}: ${list.map((r) => `${r.name} (${r.stars} stars${r.description ? ', ' + r.description : ''})`).join('; ')}.`)
}

/** Social links from the profile (plus extras). Labels never repeat your GitHub username. */
export function socialLinks(p, o) {
  const links = [{ icon: 'github', text: 'GitHub', animation: 'none', url: `https://github.com/${p.login}` }]
  if (p.twitter) links.push({ icon: 'x', text: 'X', animation: 'none', url: `https://x.com/${p.twitter}` })
  const blog = p.blog.replace(/^https?:\/\//, '').replace(/\/$/, '')
  const site = /linkedin\.com/.test(blog) ? 'linkedin' : /youtube\.com|youtu\.be/.test(blog) ? 'youtube' : /dev\.to/.test(blog) ? 'devdotto' : /medium\.com/.test(blog) ? 'medium' : /bsky\.app/.test(blog) ? 'bluesky' : null
  if (blog) links.push({ icon: site && ICONS[site] ? site : 'safari', text: site ? ICONS[site][0] : 'Website', animation: 'none', url: /^https?:/.test(p.blog) ? p.blog : 'https://' + p.blog })
  for (const x of o.extraSocials ?? []) if (ICONS[x.icon]) links.push({ ...x, animation: 'none', text: ICONS[x.icon][0] })
  return links.filter((l) => ICONS[l.icon])
}
export function socialsCard(p, o) {
  const c = cfg(o, 'socials')
  return renderScene({
    theme: o.theme, credit: o.credit, duration: 10, size: 84, width: o.width, title: c.title, cast: [{ style: o.style, seed: p.login, mood: o.mood, options: o.options }],
    beats: [{ at: 0.5, for: 3, who: 0, do: 'say', text: c.line || o.socialsLine || 'Say hi anywhere! 👋' }, { at: 4.2, for: 1, who: 0, do: 'poke' }, { at: 5, for: 3, who: 0, do: 'mood', mood: 'love' }],
    links: socialLinks(p, o),
  })
}

/** A crowd that waves goodbye, seeded from your login so it is yours. */
export function footerCard(p, o) {
  const c = cfg(o, 'footer')
  const mix = ['buddy', 'animal', 'memoji', 'bot', 'ghost', 'food', 'plant', 'planet', 'monster', 'emoji']
  const n = c.crowd === 'auto' ? Math.max(3, Math.min(9, Math.floor((o.width - 64) / 76))) : +c.crowd
  const mid = Math.floor(n / 2)
  return renderScene({
    theme: o.theme, credit: o.credit, duration: 10, size: 56, gap: 14, perRow: n, width: o.width, title: c.title, subtitle: c.line || p.name,
    cast: Array.from({ length: n }, (_, i) => ({ style: i === mid ? o.style : mix[i % mix.length], seed: i === mid ? p.login : p.login + i, options: i === mid ? o.options : undefined })),
    beats: [...Array.from({ length: n }, (_, i) => ({ at: 1 + i * 0.5, for: 1.5, who: i, do: 'mood', mood: i % 2 ? 'love' : 'happy' })), { at: 6, for: 2.5, who: mid, do: 'say', text: 'Bye! 👋' }],
  })
}

// ---------- activity cards ----------

/** Streak card: three numbers with a ring (classic), a grid your character walks along (snake), or both. */
export function streakCard(p, o) {
  begin('streak' + p.login)
  const c = cfg(o, 'streak'), a = act(p), s = streaks(a.days)
  const W = o.width, pad = 20, css = [], body = [heading(c.title)]
  const range = (x, y) => (x && y ? (x === y ? fmtShort(x) : `${fmtShort(x)} – ${fmtShort(y)}`) : '—')
  const total = a.total ?? s.total
  body.push(`<text x="${W - pad}" y="38" text-anchor="end" class="muted" font-size="12">${a.source === 'year' ? 'last 12 months' : 'recent public activity'}</text>`)
  let y = 58
  if (c.layout !== 'snake') {
    const colW = (W - pad * 2) / 3, h = 170
    const mid = pad + colW * 1.5
    const col = (i, big, label, sub) => { const cx = pad + colW * (i + 0.5); return `<g class="pop" ${delay(0.1 + i * 0.12)}><text x="${f(cx)}" y="${y + 78}" text-anchor="middle" class="fg" font-size="34" font-weight="800">${esc(big)}</text><text x="${f(cx)}" y="${y + 108}" text-anchor="middle" class="muted" font-size="14">${esc(label)}</text><text x="${f(cx)}" y="${y + 132}" text-anchor="middle" class="muted" font-size="12" opacity=".85">${esc(sub)}</text></g>` }
    body.push(col(0, short(total), a.source === 'year' ? 'Total contributions' : 'Recent contributions', s.first ? `${fmtDate(s.first)} – Present` : 'No public activity yet'))
    body.push(col(2, String(s.best), 'Longest streak', range(s.bestS, s.bestE)))
    body.push(`<rect x="${f(pad + colW)}" y="${y + 30}" width="1" height="${h - 60}" class="track"/><rect x="${f(pad + colW * 2)}" y="${y + 30}" width="1" height="${h - 60}" class="track"/>`)
    const r = 44, cy = y + 64, C = 2 * Math.PI * r
    const fillR = s.cur ? Math.max(0.08, Math.min(1, s.cur / Math.max(1, s.best))) : 0
    css.push(`@keyframes ring{0%{stroke-dashoffset:${f(C)}}100%{stroke-dashoffset:${f(C * (1 - fillR))}}}.ring{stroke-dasharray:${f(C)};stroke-dashoffset:${f(C * (1 - fillR))};animation:ring 1.4s cubic-bezier(.5,0,.2,1) both}@keyframes flick{0%,100%{transform:scale(1) rotate(-4deg)}50%{transform:scale(1.12) rotate(4deg)}}.flick{transform-origin:50% 90%;animation:flick 1.2s ease-in-out infinite}`)
    body.push(`<circle cx="${f(mid)}" cy="${cy}" r="${r}" fill="none" class="track-s" stroke-width="7"/>${fillR ? `<path class="ring acc-s" d="${ringPath(mid, cy, r)}" fill="none" stroke-width="7" stroke-linecap="round"/>` : ''}`)
    body.push(`<circle cx="${f(mid)}" cy="${cy - r}" r="13" class="bg"/><g class="flick">${glyph('flame', mid - 10, cy - r - 12, 20)}</g>`)
    if (c.ring === 'character') {
      const fc = face(o.style, { seed: p.login, x: mid - 36, y: cy - 36, size: 72, mood: s.cur >= 7 ? 'starstruck' : s.cur ? 'happy' : 'sleepy', dur: 9, options: o.options })
      css.push(fc.css); body.push(fc.svg)
      body.push(`<rect x="${f(mid - 22)}" y="${cy + r - 13}" width="44" height="24" rx="12" class="acc"/><text x="${f(mid)}" y="${cy + r + 4}" text-anchor="middle" fill="#fff" font-size="14" font-weight="900">${s.cur}</text><text x="${f(mid)}" y="${cy + r + 30}" text-anchor="middle" class="acc" font-size="15" font-weight="800">Current streak</text>`)
    } else {
      body.push(`<text x="${f(mid)}" y="${cy + 12}" text-anchor="middle" class="fg pop" font-size="34" font-weight="800">${s.cur}</text><text x="${f(mid)}" y="${cy + r + 26}" text-anchor="middle" class="acc" font-size="15" font-weight="800">Current streak</text>`)
    }
    body.push(`<text x="${f(mid)}" y="${cy + r + 46}" text-anchor="middle" class="muted" font-size="12" opacity=".85">${esc(range(s.curStart, s.curEnd))}</text>`)
    y += h
  }
  if (c.layout !== 'classic') {
    const cell = 11, g = 3
    const maxW = Math.floor((W - pad * 2 + g) / (cell + g))
    const weeks = Math.min(maxW, c.weeks === 'auto' ? (a.source === 'year' ? 53 : 14) : +c.weeks)
    const gridW = weeks * (cell + g) - g, x0 = (W - gridW) / 2, y0 = y + 22
    const today = new Date(); today.setUTCHours(0, 0, 0, 0)
    const start = new Date(today - (today.getUTCDay() + (weeks - 1) * 7) * 864e5)
    const vals = []
    for (let w = 0; w < weeks; w++) for (let d = 0; d < 7; d++) {
      const dt = new Date(+start + (w * 7 + d) * 864e5); if (dt > today) continue
      vals.push({ w, d, n: a.days[dayKey(dt)] ?? 0 })
    }
    const max = Math.max(1, ...vals.map((v) => v.n))
    const path = vals.filter((v) => v.n > 0)
    const step = Math.max(1, Math.ceil(path.length / 40)), stops = path.filter((_, i) => i % step === 0)
    const dur = Math.max(8, stops.length * 0.45)
    const tOf = new Map(stops.map((v, i) => [v, 4 + (i / Math.max(1, stops.length - 1)) * 82]))
    for (const v of vals) {
      const x = x0 + v.w * (cell + g), yy = y0 + v.d * (cell + g)
      const lvl = v.n ? Math.min(4, 1 + Math.floor((v.n / max) * 3.99)) : 0
      const t = tOf.get(v)
      const cls = t != null ? ` class="ea${stops.indexOf(v)}"` : ''
      if (t != null) css.push(`@keyframes ea${stops.indexOf(v)}{0%,${pc(t)}{opacity:1}${pc(t + 1.5)},94%{opacity:.18}100%{opacity:1}}.ea${stops.indexOf(v)}{animation:ea${stops.indexOf(v)} ${f(dur)}s linear infinite}`)
      body.push(lvl ? `<rect${cls} x="${f(x)}" y="${f(yy)}" width="${cell}" height="${cell}" rx="2.5" class="acc" opacity="${[0, 0.35, 0.55, 0.78, 1][lvl]}"/>`.replace(/^<rect class="(ea\d+)" (.*?) class="acc"/, '<rect $2 class="acc $1"') : `<rect x="${f(x)}" y="${f(yy)}" width="${cell}" height="${cell}" rx="2.5" class="track"/>`)
    }
    const sz = 26
    if (stops.length) {
      const pts = stops.map((v) => [tOf.get(v), x0 + v.w * (cell + g) + cell / 2 - sz / 2, y0 + v.d * (cell + g) + cell / 2 - sz / 2])
      const all = [[0, pts[0][1] - 30, pts[0][2]], ...pts, [92, pts.at(-1)[1], pts.at(-1)[2]], [97, pts.at(-1)[1] + 30, pts.at(-1)[2]], [100, pts[0][1] - 30, pts[0][2]]]
      css.push(`@keyframes snk{${all.map(([t, x, yy]) => `${pc(t)}{transform:translate(${f(x)}px,${f(yy)}px)}`).join('')}}.snk{animation:snk ${f(dur)}s linear infinite}`)
      const fc = face(o.style, { seed: p.login, x: 0, y: 0, size: sz, mood: 'happy', dur: f(dur), options: o.options, talk: [[4, 86]], looks: [[0, 0.8, 0.1], [100, 0.8, 0.1]] })
      css.push(fc.css); body.push(`<g class="snk">${fc.svg}</g>`)
    }
    body.push(`<text x="${f(x0)}" y="${f(y0 + 7 * (cell + g) + 14)}" class="muted" font-size="11">${s.activeDays} active days · ${short(total)} contributions</text>`)
    y = y0 + 7 * (cell + g) + 20
  }
  const H = y + 18
  return card(W, H, `<title>${s.cur} day streak, longest ${s.best} days, ${total} contributions</title>` + body.join('\n'), css.join('\n'), o, `Contribution streak for ${p.name}: current streak ${s.cur} days (${range(s.curStart, s.curEnd)}), longest streak ${s.best} days (${range(s.bestS, s.bestE)}), ${total} contributions${a.source === 'year' ? ' in the last year' : ' in recent public activity'}.`)
}

/** What you're working on, learning and listening to. The character's mood changes with each line. */
export function currentlyCard(p, o) {
  begin('now' + p.login)
  const c = cfg(o, 'currently')
  const items = [['🛠', 'Working on', c.work, c.workMood], ['📚', 'Learning', c.learn, c.learnMood], ['🎧', 'Listening to', c.listen, c.listenMood], ['✨', 'Also', c.extra, c.extraMood]].filter((x) => x[2])
  const W = o.width, n = Math.max(1, items.length), rowH = 40, top = 62
  const H = Math.max(210, top + n * rowH + 24), dur = n * 3.2
  const css = [], body = [heading(c.title)]
  const sz = Math.min(130, H - 76), fx = 28, fy = 56 + (H - 56 - sz) / 2 - 8, tx = fx + sz + 36
  const base = face(o.style, { seed: p.login, x: fx, y: fy, size: sz, mood: o.mood, dur, options: o.options })
  css.push(base.css); body.push(`<circle cx="${fx + sz / 2}" cy="${f(fy + sz / 2)}" r="${f(sz * 0.55)}" class="acc" opacity=".08"/>` + base.svg)
  items.forEach(([em, label, text, mood], k) => {
    const a = (k / n) * 100, b = ((k + 1) / n) * 100, y = top + k * rowH
    const hl = `hl${k}`
    css.push(fade(hl, dur, [[a + 1, b - 1]]))
    body.push(`<rect class="${hl}" x="${tx - 12}" y="${y - 4}" width="${W - tx - 8}" height="${rowH - 6}" rx="10" class="acc" opacity="0"/>`.replace(`class="${hl}" `, '').replace('class="acc" opacity="0"', `class="acc ${hl}"`))
    css.push(`.${hl}{fill-opacity:.12}`)
    body.push(`<g class="pop" ${delay(0.1 + k * 0.12)}><text x="${tx}" y="${y + 21}" font-size="17">${em}</text><text x="${tx + 30}" y="${y + 21}" class="muted" font-size="13" font-weight="700">${esc(label)}</text><text x="${tx + 136}" y="${y + 21}" class="fg" font-size="15" font-weight="700">${esc(clip(text, Math.floor((W - tx - 150) / 8.2)))}</text></g>`)
    if (n > 1 && mood && mood !== o.mood) {
      const alt = face(o.style, { seed: p.login, x: fx, y: fy, size: sz, mood, dur, options: o.options })
      const cls = `nm${k}`
      css.push(alt.css, fade(cls, dur, [[a + 1, b - 1]]))
      body.push(`<g class="${cls}">${alt.svg}</g>`)
    }
  })
  if (!items.length) body.push(`<text x="${tx}" y="${top + 24}" class="muted" font-size="14">Tell people what you're up to in the card settings.</text>`)
  return card(W, H, `<title>${esc(c.title)}: ${items.map((x) => `${x[1]} ${x[2]}`).join(', ')}</title>` + body.join('\n'), css.join('\n'), o, items.map((x) => `${x[1]}: ${x[2]}`).join('. ') + '.')
}

const KIND = { pr: ['PR', '#8250df'], merged: ['MERGED', '#1f9d55'], issue: ['ISSUE', '#e8743b'], release: ['RELEASE', '#2f81f7'], repo: ['NEW', '#0aa5a5'], star: ['STAR', '#e3b341'] }
/** Recent PRs, releases and repos, said one by one in speech bubbles. */
export function activityCard(p, o) {
  begin('act' + p.login)
  const c = cfg(o, 'activity'), a = act(p)
  const allow = { all: null, 'prs + releases': ['pr', 'merged', 'release'], prs: ['pr', 'merged'], releases: ['release'], repos: ['repo'] }[c.kinds]
  const items = a.recent.filter((x) => !allow || allow.includes(x.kind)).slice(0, +c.count || 5)
  const W = o.width, H = 190, n = Math.max(1, items.length), dur = n * 3.4
  const css = [], body = [heading(c.title)]
  const sz = 108, fx = 26, fy = 58
  const talk = items.map((_, k) => [(k / n) * 100 + 2, (k / n) * 100 + 14])
  const fc = face(o.style, { seed: p.login, x: fx, y: fy, size: sz, mood: o.mood, dur, options: o.options, talk, looks: [[0, 0.7, -0.1], [100, 0.7, -0.1]] })
  css.push(fc.css); body.push(fc.svg)
  const bx = fx + sz + 26, bw = W - bx - 24, by = 64
  items.forEach((it, k) => {
    const a0 = (k / n) * 100, b0 = ((k + 1) / n) * 100, cls = `ab${k}`
    css.push(`@keyframes ${cls}{0%,${pc(Math.max(0, a0 - 0.01))}{opacity:0;transform:translateY(12px)}${pc(a0 + 3)},${pc(b0 - 4)}{opacity:1;transform:none}${pc(b0)},100%{opacity:0;transform:translateY(-12px)}}.${cls}{animation:${cls} ${f(dur)}s ease-in-out infinite}`)
    const [tag, col] = KIND[it.kind] ?? ['NEWS', '#7f5af0'], tw = tag.length * 7.6 + 18
    body.push(`<g class="${cls}${k ? ' rm-hide' : ' rm-show'}"><rect x="${bx}" y="${by}" width="${f(bw)}" height="88" rx="18" class="tile" stroke-width="1.5"/><path d="M${bx + 1} ${by + 34} L${bx - 12} ${by + 44} L${bx + 1} ${by + 52}" class="tile" stroke-width="1.5"/><rect x="${bx + 18}" y="${by + 16}" width="${f(tw)}" height="20" rx="10" fill="${col}"/><text x="${f(bx + 18 + tw / 2)}" y="${by + 30}" text-anchor="middle" fill="#fff" font-size="10.5" font-weight="800" letter-spacing=".5">${tag}</text><text x="${f(bx + 30 + tw)}" y="${by + 31}" class="fg" font-size="15" font-weight="800">${esc(clip(it.text, Math.floor((bw - tw - 50) / 8.4)))}</text>${it.title ? `<text x="${bx + 18}" y="${by + 64}" class="muted" font-size="13.5">${esc(clip(it.title, Math.floor((bw - 36) / 7.2)))}</text>` : ''}</g>`)
  })
  if (!items.length) body.push(`<text x="${bx}" y="${by + 48}" class="muted" font-size="14">No recent public activity yet.</text>`)
  return card(W, H, `<title>${esc(c.title)}</title>` + body.join('\n'), css.join('\n'), o, `${c.title}: ${items.map((x) => x.text + (x.title ? ` (${x.title})` : '')).join('; ') || 'none'}.`)
}

/** Your character in the middle, tool icons orbiting around it. */
export function stackCard(p, o) {
  begin('stack' + p.login)
  const c = cfg(o, 'stack')
  const tools = (c.tools ? c.tools.split(',').map((x) => x.trim().toLowerCase().replace(/[^a-z0-9]/g, '')) : Object.entries(p.langs).sort((a, b) => b[1] - a[1]).map(([l]) => langIcon(l))).filter((k) => k && ICONS[k]).slice(0, 14)
  const W = o.width, H = 300, cx = W / 2, cy = H / 2 + 14, css = [], body = [heading(c.title)]
  const speed = { slow: 1.6, normal: 1, fast: 0.6 }[c.speed] ?? 1
  const two = c.rings === '2' && tools.length > 5
  const ringsDef = two ? [tools.slice(0, Math.ceil(tools.length * 0.4)), tools.slice(Math.ceil(tools.length * 0.4))] : [tools]
  const maxRy = H / 2 - 40, maxRx = Math.min(W / 2 - 40, 330)
  ringsDef.forEach((ring, ri) => {
    const k = two ? (ri ? 1 : 0.62) : 0.82, rx = maxRx * k, ry = maxRy * (two ? (ri ? 1 : 0.7) : 0.9)
    const period = (ri ? 34 : 22) * speed, dir = ri ? -1 : 1
    body.push(`<ellipse cx="${f(cx)}" cy="${f(cy)}" rx="${f(rx)}" ry="${f(ry)}" fill="none" class="line" stroke-width="1.2" stroke-dasharray="2 6"/>`)
    ring.forEach((t, i) => {
      const ph = (i / ring.length) * Math.PI * 2 + ri * 0.5, id = `tk${ri}_${i}`
      const pts = Array.from({ length: 25 }, (_, q) => { const a = ph + dir * (q / 24) * Math.PI * 2; return [(q / 24) * 100, cx + Math.cos(a) * rx, cy + Math.sin(a) * ry] })
      const [, x0, y0] = pts[0]
      css.push(`@keyframes ${id}{${pts.map(([q, x, y]) => `${pc(q)}{transform:translate(${f(x - x0)}px,${f(y - y0)}px)}`).join('')}}.${id}{animation:${id} ${f(period)}s linear infinite}`)
      const s = 26
      const lab = c.labels ? `<text y="${s / 2 + 15}" text-anchor="middle" class="fg" font-size="10" font-weight="700">${esc(clip(ICONS[t][0], 12))}</text>` : ''
      // starting spot as plain attributes, so it still reads when motion is off
      body.push(`<g class="${id}"><g transform="translate(${f(x0)} ${f(y0)})"><circle r="${s / 2 + 7}" class="tile" stroke-width="1.2"/>${brand(t, -s / 2, -s / 2, s)}${lab}</g></g>`)
    })
  })
  const fc = face(o.style, { seed: p.login, x: cx - 52, y: cy - 56, size: 104, mood: o.mood, dur: 12, options: o.options, looks: [[0, -0.8, 0.2], [25, 0, 0.5], [50, 0.8, 0.2], [75, 0, -0.4], [100, -0.8, 0.2]] })
  css.push(fc.css); body.push(`<circle cx="${f(cx)}" cy="${f(cy - 4)}" r="66" class="acc" opacity=".1"/>` + fc.svg)
  if (!tools.length) body.push(`<text x="${f(cx)}" y="${H - 18}" text-anchor="middle" class="muted" font-size="13">Add tools in the card settings (react, docker, figma…)</text>`)
  const names = tools.map((t) => ICONS[t][0]).join(', ')
  return card(W, H, `<title>${esc(c.title)}: ${esc(names)}</title>` + body.join('\n'), css.join('\n'), o, `Tech stack: ${names || 'none yet'}.`)
}

/** Your character points at each of your links in turn. */
export function linksCard(p, o) {
  begin('links' + p.login)
  const c = cfg(o, 'links'), links = socialLinks(p, o)
  const W = o.width, H = 200, sz = 116, fx = 24, fy = 58, css = [], body = [heading(c.title)]
  const x0 = fx + sz + 50, tile = 58, gap = 18
  const fit = Math.max(1, Math.floor((W - x0 - 20 + gap) / (tile + gap)))
  const shown = links.slice(0, fit), n = Math.max(1, shown.length), dur = n * 1.8 + 1
  const ty = 76
  const looks = [[0, 0.6, 0]]
  shown.forEach((l, i) => {
    const x = x0 + i * (tile + gap), a = ((i + 0.2) / n) * 100, b = ((i + 0.9) / n) * 100, id = `lk${i}`
    const gx = Math.min(1, 0.35 + (i / Math.max(1, n - 1)) * 0.65)
    looks.push([a, gx, 0.05], [b, gx, 0.05])
    css.push(`@keyframes ${id}{0%,${pc(Math.max(0, a - 1))}{transform:none}${pc(a + 2)}{transform:translateY(-8px) scale(1.08)}${pc(a + 5)},${pc(b)}{transform:translateY(-3px) scale(1.04)}${pc(Math.min(100, b + 2))},100%{transform:none}}.${id}{transform-origin:50% 100%;animation:${id} ${f(dur)}s ease-in-out infinite}`)
    body.push(`<g class="${id}"><rect x="${f(x)}" y="${ty}" width="${tile}" height="${tile}" rx="16" class="tile" stroke-width="1.5"/>${brand(l.icon, x + 15, ty + 15, 28)}${c.labels ? `<text x="${f(x + tile / 2)}" y="${ty + tile + 20}" text-anchor="middle" class="fg" font-size="12" font-weight="700">${esc(clip(l.text || l.icon, 11))}</text>` : ''}</g>`)
  })
  looks.push([100, 0.6, 0])
  if (c.pointer !== 'none' && shown.length) {
    const pts = []
    shown.forEach((_, i) => { const x = x0 + i * (tile + gap) + tile / 2 - 12, a = ((i + 0.2) / n) * 100, b = ((i + 0.9) / n) * 100; pts.push([a, x + 20, ty + tile * 0.55], [b, x + 20, ty + tile * 0.55]) })
    const all = [[0, pts[0][1] - 40, pts[0][2] + 20], ...pts, [100, pts[0][1] - 40, pts[0][2] + 20]]
    css.push(`@keyframes pnt{${all.map(([t, x, y]) => `${pc(t)}{transform:translate(${f(x)}px,${f(y)}px)}`).join('')}}.pnt{animation:pnt ${f(dur)}s ease-in-out infinite}`)
    body.push(`<g class="pnt">${c.pointer === 'arrow' ? '<path d="M12 0 L22 14 H15 V26 H9 V14 H2 Z" class="acc"/>' : '<path d="M0 0L0 22L6 16.5L10.5 26L14 24.5L9.6 15.2L17.5 15Z" fill="#1f1a2e" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/>'}</g>`)
  }
  const fc = face(o.style, { seed: p.login, x: fx, y: fy, size: sz, mood: o.mood, dur: f(dur), options: o.options, looks })
  css.push(fc.css); body.push(fc.svg)
  return card(W, H, `<title>${esc(c.title)}: ${shown.map((l) => l.text).join(', ')}</title>` + body.join('\n'), css.join('\n'), o, `Links: ${shown.map((l) => `${l.text} (${l.url || l.icon})`).join(', ')}.`)
}

/** Your character holding a sign. Pair it with the live counter the README adds below it. */
export function visitorsCard(p, o) {
  begin('vis' + p.login)
  const c = cfg(o, 'visitors')
  const W = o.width, H = 230, cx = W / 2, sz = 120, css = [], body = []
  const fy = 18
  const fc = face(o.style, { seed: p.login, x: cx - sz / 2, y: fy, size: sz, mood: o.mood, dur: 8, options: o.options, looks: [[0, 0, 0.6], [100, 0, 0.6]] })
  css.push(fc.css, '@keyframes sway{0%,100%{transform:rotate(-2.5deg)}50%{transform:rotate(2.5deg)}}.sway{transform-origin:50% 0;animation:sway 3.2s ease-in-out infinite}@keyframes bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-4px)}}.bob{animation:bob 3.2s ease-in-out infinite}')
  const line1 = c.text || 'Thanks for visiting!', line2 = c.count ? `You are visitor #${c.count}` : ''
  const sw = Math.min(W - 60, Math.max([...line1].length * 11 + 60, [...line2].length * 9 + 60, 260)), sh = line2 ? 74 : 54, sy = fy + sz - 18
  body.push(`<g class="bob">${fc.svg}</g>`)
  body.push(`<g class="sway"><path d="M${f(cx - sw / 3)} ${sy - 30} L${f(cx - sw / 3)} ${sy} M${f(cx + sw / 3)} ${sy - 30} L${f(cx + sw / 3)} ${sy}" class="muted-s" stroke-width="3" stroke-linecap="round"/><rect x="${f(cx - sw / 2)}" y="${sy}" width="${f(sw)}" height="${sh}" rx="12" class="tile" stroke-width="2"/><rect x="${f(cx - sw / 2 + 5)}" y="${sy + 5}" width="${f(sw - 10)}" height="${sh - 10}" rx="8" fill="none" class="acc-s" stroke-width="1.2" stroke-dasharray="3 4"/><text x="${f(cx)}" y="${sy + (line2 ? 32 : 34)}" text-anchor="middle" class="fg" font-size="19" font-weight="800">${esc(line1)}</text>${line2 ? `<text x="${f(cx)}" y="${sy + 56}" text-anchor="middle" class="acc" font-size="15" font-weight="800">${esc(line2)}</text>` : ''}</g>`)
  const Hh = Math.max(H, sy + sh + 28)
  return card(W, Hh, `<title>${esc(line1)}${line2 ? ' ' + esc(line2) : ''}</title>` + body.join('\n'), css.join('\n'), o, `${p.name}'s character holds a sign: ${line1}${line2 ? '. ' + line2 : ''}.`)
}

/** Achievement badges unlocked from your numbers, shown as RPG collectibles. */
// each badge is a livatar character: [style, options]
const ACH_ART = { 'Hello world': ['plant', { kind: 'sprout' }], 'Rising star': ['planet', { kind: 'star' }], Constellation: ['planet', { kind: 'saturn' }], Supernova: ['planet', { kind: 'sun' }], Forked: ['tool', { kind: 'wrench' }], Polyglot: ['magic', { kind: 'spellbook' }], 'Crowd pleaser': ['party', { kind: 'balloon' }], Veteran: ['dino', {}], 'PR machine': ['bot', {}], Shipper: ['vehicle', { kind: 'rocket' }], 'On fire': ['weather', { kind: 'lightning' }], Collector: ['money', { kind: 'gem' }] }
export function achievementsList(p) {
  const a = act(p), s = streaks(a.days), years = yearsSince(p.createdAt), nl = Object.keys(p.langs).length
  return [
    ['🌱', 'Hello world', 'Own a public repo', p.publicRepos >= 1, 0],
    ['⭐', 'Rising star', '10+ stars', p.stars >= 10, 0],
    ['🌟', 'Constellation', '100+ stars', p.stars >= 100, 1],
    ['💫', 'Supernova', '1,000+ stars', p.stars >= 1000, 3],
    ['🍴', 'Forked', '10+ forks', p.forks >= 10, 1],
    ['🗣️', 'Polyglot', '5+ languages', nl >= 5, 1],
    ['👥', 'Crowd pleaser', '100+ followers', p.followers >= 100, 2],
    ['🏛️', 'Veteran', '5+ years on GitHub', years >= 5, 2],
    ['🔀', 'PR machine', '10+ pull requests', (a.prs ?? 0) >= 10, 1],
    ['🚀', 'Shipper', 'Published a release', (a.releases ?? 0) >= 1, 1],
    ['🔥', 'On fire', '7-day streak', s.best >= 7, 2],
    ['📦', 'Collector', '30+ repos', p.publicRepos >= 30, 2],
  ]
}
export function achievementsCard(p, o) {
  begin('ach' + p.login)
  const c = cfg(o, 'achievements')
  const all = achievementsList(p), list = c.locked ? all : all.filter((x) => x[3])
  const W = o.width, pad = 20, gap = 10, cols = Math.max(2, Math.min(6, Math.floor((W - pad * 2 + gap) / (126 + gap))))
  const tw = (W - pad * 2 - gap * (cols - 1)) / cols, th = 96, top = 60
  const H = top + Math.max(1, Math.ceil(list.length / cols)) * (th + gap) - gap + pad + 8
  const RAR = [['Common', '#8b949e'], ['Rare', '#2f81f7'], ['Epic', '#a371f7'], ['Legendary', '#e3b341']]
  const got = all.filter((x) => x[3]).length
  const css = ['@keyframes shine{0%,75%{transform:translateX(-40px)}100%{transform:translateX(220px)}}.shine{animation:shine 5s ease-in-out infinite}'], body = [heading(c.title)]
  body.push(`<text x="${W - pad - 52}" y="38" text-anchor="end" class="muted" font-size="13"><tspan class="fg" font-weight="800">${got}</tspan> / ${all.length} unlocked</text>`)
  const art = (name, x, y, ok) => {
    const [st, opts] = ACH_ART[name] ?? ['buddy', {}]
    const fc = face(st, { seed: 'ach-' + name, x, y, size: 38, mood: ok ? 'happy' : 'sleepy', dur: 7 + (name.length % 4), options: opts })
    css.push(fc.css); return ok ? fc.svg : `<g opacity=".7" style="filter:grayscale(1)">${fc.svg}</g>`
  }
  list.forEach(([em, name, how, ok, r], i) => {
    const x = pad + (i % cols) * (tw + gap), y = top + Math.floor(i / cols) * (th + gap), [rn, rc] = RAR[r]
    const rpg = c.look === 'rpg'
    body.push(`<g class="pop" ${delay(0.05 + i * 0.06)}${ok ? '' : ' opacity=".42"'}><clipPath id="ac${i}"><rect x="${f(x)}" y="${y}" width="${f(tw)}" height="${th}" rx="14"/></clipPath><rect x="${f(x)}" y="${y}" width="${f(tw)}" height="${th}" rx="14" class="tile" stroke-width="1.2"/>${rpg && ok ? `<rect x="${f(x + 1)}" y="${y + 1}" width="${f(tw - 2)}" height="${th - 2}" rx="13" fill="none" stroke="${rc}" stroke-width="2"/>` : ''}${art(name, x + tw / 2 - 19, y + 6, ok)}${ok ? '' : `<text x="${f(x + tw / 2 + 14)}" y="${y + 42}" text-anchor="middle" font-size="13">🔒</text>`}<text x="${f(x + tw / 2)}" y="${y + 60}" text-anchor="middle" class="fg" font-size="12.5" font-weight="800">${esc(clip(name, Math.floor(tw / 7.6)))}</text><text x="${f(x + tw / 2)}" y="${y + 77}" text-anchor="middle" class="muted" font-size="10.5">${esc(clip(how, Math.floor(tw / 6)))}</text>${rpg ? `<text x="${f(x + tw - 8)}" y="${y + 15}" text-anchor="end" font-size="8.5" font-weight="800" fill="${rc}" letter-spacing=".6">${rn.toUpperCase()}</text>` : ''}${ok && rpg ? `<g clip-path="url(#ac${i})"><rect class="shine" x="${f(x)}" y="${y}" width="22" height="${th}" fill="#fff" opacity=".22" transform="skewX(-18)" style="animation-delay:${f(i * 0.4)}s"/></g>` : ''}</g>`)
  })
  const fc = face(o.style, { seed: p.login, x: W - pad - 44, y: 8, size: 44, mood: got > all.length / 2 ? 'love' : 'happy', dur: 9, options: o.options })
  css.push(fc.css); body.push(fc.svg)
  return card(W, H, `<title>${got} of ${all.length} achievements unlocked</title>` + body.join('\n'), css.join('\n'), o, `Achievements unlocked: ${all.filter((x) => x[3]).map((x) => x[1]).join(', ') || 'none yet'}. Locked: ${all.filter((x) => !x[3]).map((x) => `${x[1]} (${x[2]})`).join(', ')}.`)
}

/** Year in review, "Wrapped" style: one big stat per slide, the character reacting to each, story progress bars. */
export function wrappedCard(p, o) {
  begin('wrap' + p.login)
  const c = cfg(o, 'wrapped'), a = act(p), s = streaks(a.days)
  const year = c.year || String(new Date().getUTCFullYear())
  const months = {}, wd = [0, 0, 0, 0, 0, 0, 0]
  for (const [k, v] of Object.entries(a.days)) { months[k.slice(0, 7)] = (months[k.slice(0, 7)] ?? 0) + v; wd[new Date(k + 'T00:00:00Z').getUTCDay()] += v }
  const bestM = Object.entries(months).sort((x, y) => y[1] - x[1])[0]
  const DAYS = ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays']
  const bestD = wd.some(Boolean) ? DAYS[wd.indexOf(Math.max(...wd))] : null
  const langs = topLangs(p, 3)
  const repo = pickRepos(p, o, 'stars')[0]
  const got = achievementsList(p).filter((x) => x[3]).length
  const total = a.total ?? s.total
  const persona = s.best >= 30 ? 'The Marathoner 🏃' : bestD === 'Saturdays' || bestD === 'Sundays' ? 'The Weekend Hacker 🌙' : (a.prs ?? 0) > 50 ? 'The Collaborator 🤝' : langs.length >= 3 ? 'The Polyglot 🗣️' : 'The Builder 🛠'
  // [big, label, mood, kind]
  let slides = [
    [short(total), a.source === 'year' ? 'contributions this year' : 'recent contributions', 'happy', null, 'activity'],
    a.commits ? [short(a.commits), a.source === 'year' ? 'commits pushed' : 'commits pushed lately', 'cool', null, 'activity'] : null,
    a.prs ? [short(a.prs), 'pull requests opened', 'happy', null, 'activity'] : null,
    [`${s.best} days`, 'longest streak 🔥', 'surprised', null, 'streak'],
    s.activeDays ? [String(s.activeDays), 'days you showed up', 'love', null, 'days'] : null,
    bestD && [bestD, 'your favourite day to code', 'cool', null, 'weekday'],
    bestM && [new Date(bestM[0] + '-01T00:00:00Z').toLocaleDateString('en-US', { month: 'long', timeZone: 'UTC' }), 'your busiest month', 'happy', null, 'month'],
    langs.length && [langs[0].l, 'top language · ' + langs.map((x) => `${x.l} ${x.pct.toFixed(0)}%`).join(' · '), 'love', 'langs', 'langs'],
    repo && [clip(repo.name, 18), `top repo · ★ ${short(repo.stars)}`, 'surprised', null, 'repos'],
    [short(p.stars), 'stars across your repos ⭐', 'love', null, 'stars'],
    [`${got} / 12`, 'achievements unlocked 🏆', 'happy', null, 'ach'],
    [persona, 'your coding personality', 'cool', 'persona', 'traits'],
    [c.outro || 'See you next year ✨', `${p.name.split(' ')[0]}'s ${year}, wrapped`, 'love', 'outro', 'chips'],
  ].filter(Boolean)
  if (c.slides === 'short') slides = slides.filter((x, i) => i === 0 || x[3] || /streak|repo/.test(x[1]))
  const W = o.width, H = 260, n = slides.length, per = +c.pace || 3, dur = n * per, css = [], body = []
  const ac = o.accent || '#7f5af0'
  const bold = c.look === 'bold'
  if (bold) body.push(`<defs><linearGradient id="wg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${ac}"/><stop offset="1" stop-color="#d63384"/></linearGradient></defs><rect width="${W}" height="${H}" rx="18" fill="url(#wg)"/><circle cx="${W - 90}" cy="40" r="120" fill="#fff" opacity=".08"/><circle cx="60" cy="${H}" r="90" fill="#000" opacity=".08"/>`)
  else if (c.look === 'soft') body.push(`<rect width="${W}" height="${H}" rx="18" class="acc" opacity=".1"/>`)
  const T = bold ? 'fill="#fff"' : 'class="fg"', M = bold ? 'fill="#fff" opacity=".82"' : 'class="muted"', A = bold ? 'fill="#fff"' : 'class="acc"'
  const fxs = seasonFx(W, H, c.season); css.push(fxs.css); body.push(fxs.svg)
  // story progress bars across the top, each filling during its slide
  const bw = (W - 56 - (n - 1) * 5) / n
  slides.forEach((_, k) => {
    const x = 28 + k * (bw + 5), a0 = (k / n) * 100, b0 = ((k + 1) / n) * 100
    css.push(`@keyframes wp${k}{0%,${pc(a0)}{transform:scaleX(0)}${pc(b0)},100%{transform:scaleX(1)}}.wp${k}{transform:scaleX(0);transform-origin:0 50%;animation:wp${k} ${dur}s linear infinite}`)
    body.push(`<rect x="${f(x)}" y="18" width="${f(bw)}" height="4" rx="2" ${bold ? 'fill="#fff" opacity=".3"' : 'class="track"'}/><rect class="wp${k}" x="${f(x)}" y="18" width="${f(bw)}" height="4" rx="2" ${bold ? 'fill="#fff"' : 'class="acc"'}/>`)
  })
  body.push(`<text x="28" y="54" ${A} font-size="14" font-weight="800" letter-spacing="2.5">${esc(year)} WRAPPED</text><text x="28" y="74" ${M} font-size="13">${esc(p.name)} on GitHub</text>`)
  const sz = 150, fxp = W - sz - 36, fy = (H - sz) / 2 + 18
  if (bold) body.push(`<circle cx="${fxp + sz / 2}" cy="${fy + sz / 2}" r="${sz * 0.56}" fill="#fff" opacity=".16"/>`)
  const base = face(o.style, { seed: p.login, x: fxp, y: fy, size: sz, mood: o.mood, dur, options: o.options })
  css.push(base.css); body.push(base.svg)
  // middle: the year at a glance (monthly bars + chips), so the card never feels empty
  const midX = Math.round(W * 0.43), midW = fxp - midX - 34
  const maxW = (midW > 180 ? midX : fxp) - 50, byMood = {}
  // the middle panel changes with every slide: a chart or list that backs up the big number
  const panels = {}
  if (midW > 180) {
    const now = new Date(); now.setUTCHours(0, 0, 0, 0)
    const weekly = a.source !== 'year'
    let mv, lab
    if (weekly) {
      mv = Array(12).fill(0)
      for (const [k, v] of Object.entries(a.days)) { const w = 11 - Math.floor((now - new Date(k + 'T00:00:00Z')) / (7 * 864e5)); if (w >= 0 && w < 12) mv[w] += v }
      lab = mv.map((_, i) => (i === 0 ? '12w' : i === 11 ? 'now' : ''))
    } else {
      const mk = Array.from({ length: 12 }, (_, i) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11 + i, 1)).toISOString().slice(0, 7))
      mv = mk.map((k) => months[k] ?? 0); lab = mk.map((k) => 'JFMAMJJASOND'[+k.slice(5) - 1])
    }
    const top0 = 62, ph = 178, cy0 = 100, ch = 70
    body.push(`<rect x="${midX - 14}" y="${top0}" width="${f(midW + 28)}" height="${ph}" rx="16" ${bold ? 'fill="#fff" opacity=".12"' : 'class="tile" stroke-width="1.2"'}/>`)
    css.push('@keyframes wbar{0%{transform:scaleY(0)}100%{transform:scaleY(1)}}.wbar{transform-origin:50% 100%;animation:wbar .7s cubic-bezier(.3,1.3,.5,1) both}')
    const head = (t) => `<text x="${midX}" y="${top0 + 26}" ${M} font-size="12" font-weight="700" letter-spacing="1">${esc(t)}</text>`
    const fillOn = (hi) => (bold ? `fill="#fff" opacity="${hi ? 1 : 0.5}"` : `class="acc" opacity="${hi ? 1 : 0.42}"`)
    const bars = (vals, labels, hi) => {
      const mx = Math.max(1, ...vals), gw = midW / vals.length, bw2 = Math.max(6, Math.min(34, gw - 6))
      return vals.map((v, i) => { const h = Math.max(3, (v / mx) * ch), x = midX + i * gw + (gw - bw2) / 2; return `<rect class="wbar" x="${f(x)}" y="${f(cy0 + ch - h)}" width="${f(bw2)}" height="${f(h)}" rx="${f(Math.min(4, bw2 / 2))}" ${fillOn(hi(i, v))}/><text x="${f(x + bw2 / 2)}" y="${cy0 + ch + 15}" text-anchor="middle" ${M} font-size="9.5">${esc(labels[i])}</text>` }).join('')
    }
    const rows = (items) => items.map(([name, v, frac, col], i) => { const y = cy0 + 4 + i * 34; return `<text x="${midX}" y="${y + 8}" ${T} font-size="13" font-weight="800">${esc(clip(name, Math.floor(midW / 9)))}</text><text x="${midX + midW}" y="${y + 8}" text-anchor="end" ${M} font-size="12">${esc(v)}</text><rect x="${midX}" y="${y + 15}" width="${f(midW)}" height="7" rx="3.5" ${bold ? 'fill="#fff" opacity=".2"' : 'class="track"'}/><rect class="grow" x="${midX}" y="${y + 15}" width="${f(Math.max(4, midW * frac))}" height="7" rx="3.5" ${col ? `fill="${col}"` : fillOn(true)}/>` }).join('')
    css.push('@keyframes grow{0%{transform:scaleX(0)}100%{transform:scaleX(1)}}.grow{transform-origin:0 50%;animation:grow .8s cubic-bezier(.5,0,.2,1) both}')
    const chip = (items) => { const cw = (midW - 12) / items.length; return items.map((t, i) => `<rect x="${f(midX + i * (cw + 6))}" y="${cy0 + ch + 30}" width="${f(cw)}" height="30" rx="15" ${bold ? 'fill="#fff" opacity=".2"' : 'class="track"'}/><text x="${f(midX + i * (cw + 6) + cw / 2)}" y="${cy0 + ch + 50}" text-anchor="middle" ${T} font-size="12.5" font-weight="800">${esc(t)}</text>`).join('') }
    const actHead = weekly ? 'LAST 12 WEEKS' : 'YOUR YEAR'
    const mxi = mv.indexOf(Math.max(...mv))
    panels.activity = head(actHead) + bars(mv, lab, (i) => i === mxi) + chip([`${short(total)} total`, `${short(a.commits ?? 0)} commits`, `${short(a.prs ?? 0)} PRs`])
    panels.month = head(actHead + ' · BUSIEST') + bars(mv, lab, (i) => i === mxi) + chip([`peak ${short(mv[mxi])}`, `${s.activeDays} active days`])
    // streak: the last 28 days as squares, the current run lit
    {
      const days28 = Array.from({ length: 28 }, (_, i) => dayKey(new Date(+now - (27 - i) * 864e5)))
      const cs = Math.min(22, (midW - 13 * 4) / 14)
      let g = head('LAST 4 WEEKS')
      days28.forEach((k, i) => { const x = midX + (i % 14) * (cs + 4), y = cy0 + Math.floor(i / 14) * (cs + 6); const on = (a.days[k] ?? 0) > 0; g += `<rect x="${f(x)}" y="${f(y)}" width="${f(cs)}" height="${f(cs)}" rx="5" ${on ? fillOn(true) : bold ? 'fill="#fff" opacity=".18"' : 'class="track"'}/>` })
      panels.streak = g + chip([`🔥 ${s.best}d best`, `⚡ ${s.cur}d now`, `${s.activeDays} days`])
      panels.days = g + chip([`${s.activeDays} active days`, `${Math.round((s.activeDays / Math.max(1, Object.keys(a.days).length ? (now - new Date((s.first || dayKey(now)) + 'T00:00:00Z')) / 864e5 + 1 : 1)) * 100)}% of days`])
    }
    const dIdx = wd.indexOf(Math.max(...wd))
    panels.weekday = head('BY DAY OF WEEK') + bars([1, 2, 3, 4, 5, 6, 0].map((d) => wd[d]), ['M', 'T', 'W', 'T', 'F', 'S', 'S'], (i) => [1, 2, 3, 4, 5, 6, 0][i] === dIdx) + chip([bestD ? `${bestD.slice(0, 3)} is your day` : '—', `${short(Math.max(...wd))} on ${bestD ? bestD.slice(0, 3) : '—'}`])
    panels.langs = head('TOP LANGUAGES') + rows(langs.map((x) => [x.l, x.pct.toFixed(0) + '%', x.pct / 100, langColor(x.l)]))
    const tr = pickRepos(p, o, 'stars').slice(0, 3), rmax = Math.max(1, ...tr.map((r) => r.stars))
    panels.repos = head('TOP REPOS') + rows(tr.map((r) => [r.name, '★ ' + short(r.stars), r.stars / rmax]))
    panels.stars = head('WHERE THE STARS ARE') + rows(tr.map((r) => [r.name, '★ ' + short(r.stars), r.stars / Math.max(1, p.stars)]))
    {
      const ach = achievementsList(p), cw = (midW - 5 * 6) / 6
      panels.ach = head('ACHIEVEMENTS') + ach.map(([em, name, , ok], i) => { const x = midX + (i % 6) * (cw + 6), y = cy0 + Math.floor(i / 6) * 48; return `<rect x="${f(x)}" y="${y}" width="${f(cw)}" height="42" rx="10" ${bold ? `fill="#fff" opacity="${ok ? 0.28 : 0.1}"` : `class="track" opacity="${ok ? 1 : 0.5}"`}/><text x="${f(x + cw / 2)}" y="${y + 28}" text-anchor="middle" font-size="18" opacity="${ok ? 1 : 0.35}">${ok ? em : '🔒'}</text>` }).join('')
    }
    const traits = [s.best >= 7 ? '🔥 consistent' : '🌱 growing', bestD === 'Saturdays' || bestD === 'Sundays' ? '🌙 weekend coder' : '☀️ weekday coder', langs.length >= 3 ? '🗣️ polyglot' : '🎯 focused', (a.prs ?? 0) >= 10 ? '🤝 collaborator' : '🛠 builder']
    panels.traits = head('TRAITS') + traits.map((t, i) => { const cw = (midW - 8) / 2, x = midX + (i % 2) * (cw + 8), y = cy0 + Math.floor(i / 2) * 44; return `<rect x="${f(x)}" y="${y}" width="${f(cw)}" height="36" rx="18" ${bold ? 'fill="#fff" opacity=".2"' : 'class="track"'}/><text x="${f(x + cw / 2)}" y="${y + 23}" text-anchor="middle" ${T} font-size="13" font-weight="800">${esc(t)}</text>` }).join('')
    panels.chips = head(`${year} IN NUMBERS`) + [[short(total), 'contributions'], [`${s.best}d`, 'best streak'], [short(p.stars), 'stars'], [`${got}/12`, 'badges']].map(([v, l], i) => { const cw = (midW - 8) / 2, x = midX + (i % 2) * (cw + 8), y = cy0 + Math.floor(i / 2) * 50; return `<text x="${f(x)}" y="${y + 22}" ${T} font-size="24" font-weight="900">${esc(v)}</text><text x="${f(x)}" y="${y + 40}" ${M} font-size="11.5">${esc(l)}</text>` }).join('')
  }
  slides.forEach(([big, label, mood, kind, panel], k) => {
    const a0 = (k / n) * 100, b0 = ((k + 1) / n) * 100, cls = `ws${k}`
    css.push(`@keyframes ${cls}{0%,${pc(Math.max(0, a0 - 0.01))}{opacity:0;transform:translateY(16px) scale(.96)}${pc(a0 + 2.5)},${pc(b0 - 2.5)}{opacity:1;transform:none}${pc(b0)},100%{opacity:0;transform:translateY(-16px)}}.${cls}{animation:${cls} ${dur}s cubic-bezier(.3,1.3,.5,1) infinite}`)
    const len = [...big].length, fs = Math.max(26, Math.min(64, Math.floor(maxW / (len * 0.62))))
    let extra = ''
    if (kind === 'langs') {
      let x = 30; const bwid = Math.min(360, maxW - 10)
      extra = `<g>${langs.map((x0, i) => { const w = (x0.pct / 100) * bwid; const r = `<rect x="${f(x)}" y="206" width="${f(Math.max(3, w - 2))}" height="10" rx="5" fill="${langColor(x0.l)}"/>`; x += w; return r }).join('')}</g>`
    }
    body.push(`<g class="${cls}${k ? ' rm-hide' : ' rm-show'}"><text x="28" y="${kind === 'langs' ? 150 : 158}" ${T} font-size="${fs}" font-weight="900" letter-spacing="-1">${esc(big)}</text><text x="30" y="${kind === 'langs' ? 186 : 194}" ${M} font-size="16" font-weight="600">${esc(clip(label, Math.floor(maxW / 8)))}</text>${extra}</g>`)
    if (panels[panel]) body.push(`<g class="${cls}${k ? ' rm-hide' : ' rm-show'}">${panels[panel]}</g>`)
    if (mood !== o.mood) (byMood[mood] ??= []).push([a0 + 1, b0 - 1])
  })
  Object.entries(byMood).forEach(([mood, wins], k) => { const alt = face(o.style, { seed: p.login, x: fxp, y: fy, size: sz, mood, dur, options: o.options }); css.push(alt.css, fade(`wm${k}`, dur, wins)); body.push(`<g class="wm${k}">${alt.svg}</g>`) })
  const o2 = bold ? { ...o, theme: 'transparent', creditFill: '#fff' } : o
  return card(W, H, `<title>${esc(year)} Wrapped for ${esc(p.name)}</title>` + body.join('\n'), css.join('\n'), o2, `${year} Wrapped: ${slides.map((x) => `${x[0]} ${x[1]}`).join('; ')}.`)
}

/** One repo, big: name, tagline, language, an animated star count and its own character. */
export function spotlightCard(p, o) {
  begin('spot' + p.login)
  const c = cfg(o, 'spotlight')
  const all = pickRepos(p, o, 'stars'), r = (c.repo && p.repos.find((x) => x.name.toLowerCase() === c.repo.toLowerCase())) || all[0]
  const W = o.width, H = 220, css = [], body = []
  if (!r) return card(W, 120, `<title>No repos</title><text x="24" y="66" class="muted" font-size="14">No public repositories yet</text>`, '', o)
  const sz = 150, fx = W - sz - 34, fy = 36
  body.push(`<rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="17" class="acc" opacity=".07"/><text x="28" y="44" class="acc" font-size="12" font-weight="800" letter-spacing="2">⭐ SPOTLIGHT</text>`)
  const maxW = fx - 50
  body.push(`<text x="28" y="${86}" class="fg pop" font-size="${Math.max(22, Math.min(38, Math.floor(maxW / ([...r.name].length * 0.6))))}" font-weight="900" letter-spacing="-0.8">${esc(r.name)}</text>`)
  wrap(c.tagline || r.description || 'No description', Math.floor(maxW / 8), 2).forEach((l, k) => body.push(`<text x="28" y="${118 + k * 22}" class="muted pop" ${delay(0.15)} font-size="16">${esc(l)}</text>`))
  let x = 28
  const chip = (t, col) => { const w = [...t].length * 7.6 + 26; const g = `<g class="pop" ${delay(0.3)}><rect x="${f(x)}" y="170" width="${f(w)}" height="28" rx="14" class="tile" stroke-width="1.2"/>${col ? `<circle cx="${f(x + 14)}" cy="184" r="5" fill="${col}"/>` : ''}<text x="${f(x + (col ? 24 : 13))}" y="189" class="fg" font-size="13" font-weight="700">${esc(t)}</text></g>`; x += w + 8; return g }
  if (r.language) body.push(chip(r.language, langColor(r.language)))
  body.push(chip(`★ ${short(r.stars)}`), chip(`⑂ ${short(r.forks)}`))
  css.push('@keyframes twk{0%,100%{transform:scale(1) rotate(0)}50%{transform:scale(1.25) rotate(18deg)}}.twk{transform-origin:50% 50%;animation:twk 2.4s ease-in-out infinite}')
  ;[[fx - 10, 40], [fx + sz + 4, 70], [fx + 20, fy + sz - 4]].forEach(([sx, sy], i) => body.push(`<text class="twk" style="animation-delay:${-i * 0.8}s" x="${f(sx)}" y="${f(sy)}" font-size="${14 + i * 3}" fill="#e3b341">✦</text>`))
  const fc = c.character === 'yours' ? face(o.style, { seed: p.login, x: fx, y: fy, size: sz, mood: 'happy', dur: 9, options: o.options }) : face(o.repoStyle || 'animal', { seed: r.name, x: fx, y: fy, size: sz, mood: 'happy', dur: 9 })
  css.push(fc.css); body.push(`<circle cx="${fx + sz / 2}" cy="${fy + sz / 2}" r="${sz * 0.55}" class="acc" opacity=".1"/>` + fc.svg)
  return card(W, H, `<title>Spotlight: ${esc(r.name)}</title>` + body.join('\n'), css.join('\n'), o, `Featured repository ${r.name}: ${c.tagline || r.description || ''}. ${r.language || ''}, ${r.stars} stars, ${r.forks} forks.`)
}

/** Your character says your motto, or rotates through several lines. */
export function quoteCard(p, o) {
  begin('quote' + p.login)
  const c = cfg(o, 'quote')
  const lines = String(c.quotes || '').split('|').map((x) => x.trim()).filter(Boolean).slice(0, 6)
  const sz = { small: 90, medium: 120, large: 150 }[c.size] ?? 120
  const W = o.width, H = Math.max(180, sz + 60) + (c.title ? 30 : 0), n = Math.max(1, lines.length), dur = n * 4, css = [], body = []
  if (c.title) body.push(heading(c.title))
  const top = c.title ? 30 : 0, fx = 28, fy = top + (H - top - sz) / 2
  const fc = face(o.style, { seed: p.login, x: fx, y: fy, size: sz, mood: o.mood, dur, options: o.options, talk: lines.map((_, k) => [(k / n) * 100 + 3, (k / n) * 100 + 18]), looks: [[0, 0.6, 0], [100, 0.6, 0]] })
  css.push(fc.css); body.push(fc.svg)
  const bx = fx + sz + 28, bw = W - bx - 24, by = top + 30, bh = H - top - 60
  body.push(`<rect x="${bx}" y="${by}" width="${f(bw)}" height="${bh}" rx="20" class="tile" stroke-width="1.5"/><path d="M${bx + 1} ${by + bh / 2 - 10} L${bx - 14} ${by + bh / 2} L${bx + 1} ${by + bh / 2 + 10}" class="tile" stroke-width="1.5"/><text x="${bx + 18}" y="${by + 40}" class="acc" font-size="46" font-weight="900" opacity=".35">“</text>`)
  lines.forEach((l, k) => {
    const a0 = (k / n) * 100, b0 = ((k + 1) / n) * 100, cls = `qt${k}`
    if (n > 1) css.push(`@keyframes ${cls}{0%,${pc(Math.max(0, a0 - 0.01))}{opacity:0}${pc(a0 + 2)},${pc(b0 - 2)}{opacity:1}${pc(b0)},100%{opacity:0}}.${cls}{animation:${cls} ${dur}s ease-in-out infinite}`)
    const ls = wrap(l, Math.floor((bw - 80) / 9.6), 3)
    const y0 = by + bh / 2 - (ls.length - 1) * 13 + 7
    body.push(`<g class="${n > 1 ? cls : ''}${k ? ' rm-hide' : ' rm-show'}">${ls.map((t, i) => `<text x="${bx + 56}" y="${f(y0 + i * 26)}" class="fg" font-size="19" font-weight="700" font-style="italic">${esc(t)}</text>`).join('')}</g>`)
  })
  return card(W, H, `<title>${esc(lines[0] || '')}</title>` + body.join('\n'), css.join('\n'), o, `${p.name}'s character says: ${lines.join(' / ')}`)
}

/** Progress bars toward goals you set ("stars 1000 Reach 1k stars"), filling up from your real numbers. */
export function goalsCard(p, o) {
  begin('goals' + p.login)
  const c = cfg(o, 'goals'), a = act(p), s = streaks(a.days)
  const val = { stars: p.stars, followers: p.followers, repos: p.publicRepos, forks: p.forks, commits: a.commits, prs: a.prs, issues: a.issues, reviews: a.reviews ?? 0, releases: a.releases ?? 0, streak: s.cur, best: s.best, days: s.activeDays, langs: Object.keys(p.langs).length, contributions: a.total ?? s.total }
  const goals = [c.g1, c.g2, c.g3, c.g4].map((g) => String(g || '').trim().match(/^(\w+)\s+([\d.]+k?)\s*(.*)$/)).filter((m) => m && val[m[1].toLowerCase()] != null).map((m) => { const t = /k$/.test(m[2]) ? parseFloat(m[2]) * 1000 : +m[2]; return { k: m[1].toLowerCase(), t, label: m[3] || `${short(t)} ${m[1]}`, v: val[m[1].toLowerCase()] ?? 0 } })
  const W = o.width, pad = 22, rowH = 46, top = 66, H = top + Math.max(1, goals.length) * rowH + 22
  const css = ['@keyframes grow{0%{transform:scaleX(0)}100%{transform:scaleX(1)}}.grow{transform:scaleX(0);transform-origin:0 50%;animation:grow 1.2s cubic-bezier(.5,0,.2,1) forwards}'], body = [heading(c.title)]
  const bx = pad + 200, bw = W - bx - pad - 110
  goals.forEach((g, i) => {
    const y = top + i * rowH, r = Math.min(1, g.v / (g.t || 1)), done = r >= 1
    body.push(`<g class="pop" ${delay(0.1 + i * 0.1)}><text x="${pad}" y="${y + 14}" class="fg" font-size="14" font-weight="700">${done ? '✅ ' : ''}${esc(clip(g.label, 24))}</text><rect x="${bx}" y="${y + 3}" width="${f(bw)}" height="14" rx="7" class="track"/><rect class="grow acc" ${delay(0.3 + i * 0.15)} x="${bx}" y="${y + 3}" width="${f(Math.max(6, bw * r))}" height="14" rx="7"/><text x="${W - pad}" y="${y + 15}" text-anchor="end" class="muted" font-size="13"><tspan class="fg" font-weight="800">${short(g.v)}</tspan> / ${short(g.t)}</text></g>`)
  })
  if (!goals.length) body.push(`<text x="${pad}" y="${top + 20}" class="muted" font-size="13">Set goals in the card settings, e.g. "stars 1000 Reach 1k stars".</text>`)
  const fc = face(o.style, { seed: p.login, x: W - pad - 44, y: 10, size: 44, mood: goals.some((g) => g.v >= g.t) ? 'love' : 'happy', dur: 9, options: o.options })
  css.push(fc.css); body.push(fc.svg)
  return card(W, H, `<title>${esc(c.title)}</title>` + body.join('\n'), css.join('\n'), o, goals.map((g) => `${g.label}: ${g.v} of ${g.t}`).join('. '))
}

// ---------- creative cards (same data, different stories) ----------

const topLangs = (p, n) => {
  const all = Object.entries(p.langs).sort((a, b) => b[1] - a[1]), total = all.reduce((a, [, v]) => a + v, 0) || 1
  return all.slice(0, n).map(([l, v]) => ({ l, pct: (v / total) * 100 }))
}

/** A terminal session: `whoami`, `ls repos`, `cat stack` lines appear one by one, then loop. */
export function terminalCard(p, o) {
  begin('term' + p.login)
  const c = cfg(o, 'terminal')
  const W = o.width, pad = 22, lh = 21, dur = 14
  const langs = topLangs(p, 5), repos = pickRepos(p, o).slice(0, 4), a = act(p)
  let lines = [
    ['cmd', `whoami`], ['out', `${p.name}${p.location ? ' · ' + p.location : ''}`], ['dim', clip(p.bio || 'Building things on GitHub', Math.floor((W - 200) / 7.8))],
    ['cmd', `gh stats`], ['out', `★ ${short(p.stars)} stars   ⑂ ${short(p.forks)} forks   ${short(p.followers)} followers   ${a.prs ? short(a.prs) + ' PRs' : p.publicRepos + ' repos'}`],
    ['cmd', `ls ~/projects`], ['out', repos.map((r) => r.name).join('   ') || '(empty)'],
    ['cmd', `cat stack.txt`], ['out', langs.map((x) => x.l).join(' · ') || '—'],
    ['cmd', `echo $STATUS`], ['ok', (o.roles?.[0] || 'Open to collaborate') + ' ✓'],
  ]
  if (c.lines === 'short') lines = [...lines.slice(0, 3), ...lines.slice(5, 7), ...lines.slice(9)]
  const top = 52, H = top + lines.length * lh + pad + 10
  const css = [], body = []
  body.push(`<rect x="0" y="0" width="${W}" height="38" rx="18" class="track"/><rect x="0" y="20" width="${W}" height="18" class="track"/>`)
  ;['#ff5f57', '#febc2e', '#28c840'].forEach((col, i) => body.push(`<circle cx="${22 + i * 18}" cy="19" r="6" fill="${col}"/>`))
  body.push(`<text x="${W / 2}" y="24" text-anchor="middle" class="muted mono" font-size="12">${esc(c.prompt)}</text>`)
  const step = 45 / lines.length
  lines.forEach(([kind, t], i) => {
    const a0 = 2 + i * step, id = `tl${i}`
    css.push(`@keyframes ${id}{0%,${pc(a0)}{opacity:0}${pc(a0 + 0.6)},96%{opacity:1}100%{opacity:0}}.${id}{opacity:0;animation:${id} ${dur}s steps(1,end) infinite}`)
    const y = top + i * lh + 12
    const txt = kind === 'cmd' ? `<tspan class="acc">❯</tspan> <tspan class="fg" font-weight="700">${esc(t)}</tspan>` : `<tspan class="${kind === 'dim' ? 'muted' : 'fg'}"${kind === 'ok' ? ' fill="#1f9d55"' : ''}>${esc(clip(t, Math.floor((W - pad * 2 - 90) / 7.8)))}</tspan>`
    body.push(`<text class="${id} mono rm-show" x="${pad}" y="${y}" font-size="13.5">${txt}</text>`)
  })
  css.push(`@keyframes cblink{0%,49%{opacity:1}50%,100%{opacity:0}}.cblink{animation:cblink 1s steps(1,end) infinite}`)
  body.push(`<rect class="cblink acc" x="${pad}" y="${top + lines.length * lh - 2}" width="8" height="15"/>`)
  const fc = face(o.style, { seed: p.login, x: W - pad - 76, y: 52, size: 76, mood: o.mood, dur, options: o.options, talk: [[2, 30]], looks: [[0, -0.8, 0.3], [60, -0.8, 0.5], [70, 0, 0], [100, -0.8, 0.3]] })
  css.push(fc.css); body.push(fc.svg)
  return card(W, H, `<title>${esc(p.name)} in a terminal</title>` + body.join('\n'), css.join('\n'), o, lines.map((l) => (l[0] === 'cmd' ? '$ ' : '') + l[1]).join('. '))
}

/** RPG character sheet: level from years, class from top language, attribute bars from stats. */
export function rpgCard(p, o) {
  begin('rpg' + p.login)
  const c = cfg(o, 'rpg')
  const W = o.width, H = 250, pad = 22
  const years = yearsSince(p.createdAt), lang = topLangs(p, 1)[0]?.l || 'Code'
  const CLASS = { TypeScript: 'Type Sorcerer', JavaScript: 'Script Rogue', Python: 'Serpent Sage', Rust: 'Iron Paladin', Go: 'Gopher Ranger', Java: 'Bean Knight', 'C++': 'Template Warlock', C: 'Pointer Monk', Ruby: 'Gem Bard', PHP: 'Elephant Tamer', Swift: 'Swift Archer', Kotlin: 'Island Druid', HTML: 'Markup Mason', CSS: 'Style Illusionist', Shell: 'Shell Shaman', Dart: 'Dart Duelist' }
  const klass = c.klass || CLASS[lang] || `${lang} Adventurer`
  const lvl = Math.max(1, Math.round(years * 3 + Math.log2(1 + p.stars) * 2 + Math.log2(1 + p.publicRepos)))
  const cap = (v, m) => Math.max(0.06, Math.min(1, Math.log10(1 + v) / Math.log10(1 + m)))
  const attrs = [['STR', 'stars', p.stars, cap(p.stars, 5000)], ['INT', 'repos', p.publicRepos, cap(p.publicRepos, 300)], ['CHA', 'followers', p.followers, cap(p.followers, 5000)], ['DEX', 'forks', p.forks, cap(p.forks, 2000)], ['WIS', 'years', years, Math.min(1, years / 15 + 0.06)]]
  const css = ['@keyframes grow{0%{transform:scaleX(0)}100%{transform:scaleX(1)}}.grow{transform:scaleX(0);transform-origin:0 50%;animation:grow 1s cubic-bezier(.5,0,.2,1) forwards}', '@keyframes shine{0%,70%{transform:translateX(-60px)}100%{transform:translateX(260px)}}.shine{animation:shine 4s ease-in-out infinite}']
  const body = []
  body.push(`<rect x="${pad}" y="${pad}" width="190" height="${H - pad * 2}" rx="14" class="tile" stroke-width="1.5"/><rect x="${pad + 6}" y="${pad + 6}" width="178" height="${H - pad * 2 - 12}" rx="10" fill="none" class="acc-s" stroke-width="1" stroke-dasharray="3 4"/>`)
  const fc = face(o.style, { seed: p.login, x: pad + 27, y: pad + 22, size: 136, mood: o.mood, dur: 10, options: o.options })
  css.push(fc.css); body.push(fc.svg)
  body.push(`<rect x="${pad + 45}" y="${H - pad - 44}" width="100" height="26" rx="13" class="acc"/><text x="${pad + 95}" y="${H - pad - 26}" text-anchor="middle" fill="#fff" font-size="13" font-weight="800">LV ${lvl}</text>`)
  const x0 = pad + 214, bw = W - x0 - pad - 150
  body.push(`<text x="${x0}" y="${pad + 26}" class="fg" font-size="24" font-weight="800">${esc(clip(p.name, 24))}</text><text x="${x0}" y="${pad + 48}" class="acc" font-size="14" font-weight="700">${esc(klass)}</text>${p.location ? `<text x="${W - pad}" y="${pad + 48}" text-anchor="end" class="muted" font-size="12">${esc(clip(p.location, 22))}</text>` : ''}`)
  attrs.forEach(([k, label, v, r], i) => {
    const y = pad + 74 + i * 30
    body.push(`<text x="${x0}" y="${y + 11}" class="fg mono" font-size="13" font-weight="800">${k}</text><rect x="${x0 + 44}" y="${y}" width="${f(bw)}" height="14" rx="7" class="track"/><g clip-path="url(#rb${i})"><rect class="grow acc" style="animation-delay:${f(0.2 + i * 0.15)}s" x="${x0 + 44}" y="${y}" width="${f(bw * r)}" height="14" rx="7"/><rect class="shine" x="${x0 + 44}" y="${y}" width="24" height="14" fill="#fff" opacity=".35"/></g><clipPath id="rb${i}"><rect x="${x0 + 44}" y="${y}" width="${f(bw * r)}" height="14" rx="7"/></clipPath><text x="${W - pad}" y="${y + 12}" text-anchor="end" class="muted" font-size="12.5"><tspan class="fg" font-weight="800">${esc(short(v))}</tspan> ${label}</text>`)
  })
  return card(W, H, `<title>${esc(p.name)}, level ${lvl} ${esc(klass)}</title>` + body.join('\n'), css.join('\n'), o, `RPG sheet: ${p.name}, level ${lvl} ${klass}. ${attrs.map((x) => `${x[0]} ${x[2]} ${x[1]}`).join(', ')}.`)
}

/** Your character in the middle, top languages orbiting as planets. Sized so nothing leaves the card or collides. */
export function orbitCard(p, o) {
  begin('orbit' + p.login)
  const c = cfg(o, 'orbit')
  const W = o.width, H = 340, cx = W / 2, cy = H / 2 + 14
  const langs = topLangs(p, +c.count || 6), css = [], body = [heading(c.title, 24)]
  const speed = { slow: 1.6, normal: 1, fast: 0.6 }[c.speed] ?? 1
  if (c.stars) {
    for (let i = 0; i < 26; i++) {
      const sx = 12 + ((i * 137.5) % (W - 24)), sy = 56 + ((i * 89) % (H - 70)), id = `tw${i % 4}`
      body.push(`<circle cx="${f(sx)}" cy="${f(sy)}" r="${i % 3 ? 1.2 : 1.8}" class="muted ${id}" opacity=".5"/>`)
    }
    for (let k = 0; k < 4; k++) css.push(`@keyframes tw${k}{0%,100%{opacity:.15}50%{opacity:.7}}.tw${k}{animation:tw${k} ${2 + k * 0.7}s ease-in-out infinite ${k * -0.6}s}`)
  }
  // room for the planet + its label on every side
  const labH = c.labels === 'none' ? 0 : c.labels === 'name' ? 16 : 30
  const maxRx = Math.min(W / 2 - 70, 360), maxRy = H / 2 - 28 - labH / 2 - 14, minRx = 104, minRy = 78
  const n = langs.length
  const single = c.layout === 'single'
  langs.forEach(({ l, pct: share }, i) => {
    const k = single || n === 1 ? 1 : i / (n - 1)
    const rx = single ? maxRx : minRx + (maxRx - minRx) * k
    const ry = c.layout === 'flat' ? Math.max(40, rx * 0.22) : single ? maxRy : minRy + (maxRy - minRy) * k
    const period = (single ? 24 : 12 + i * 5) * speed, r = 7 + Math.sqrt(share) * 1.3
    if (!single || i === 0) body.push(`<ellipse cx="${f(cx)}" cy="${f(cy)}" rx="${f(rx)}" ry="${f(ry)}" fill="none" class="line" stroke-width="1.2" stroke-dasharray="2 5"/>`)
    // spread start angles evenly (golden angle) so planets and labels don't bunch up
    const ph = single ? (i / n) * Math.PI * 2 : i * 2.39996
    const pts = Array.from({ length: 25 }, (_, q) => { const t = (q / 24) * Math.PI * 2 + ph; return [(q / 24) * 100, cx + Math.cos(t) * rx, cy + Math.sin(t) * ry] })
    const id = `pl${i}`
    const [, x0, y0] = pts[0]
    css.push(`@keyframes ${id}{${pts.map(([q, x, y]) => `${pc(q)}{transform:translate(${f(x - x0)}px,${f(y - y0)}px)}`).join('')}}.${id}{animation:${id} ${f(period)}s linear infinite}`)
    const ic = langIcon(l)
    const planet = ic ? `<circle r="${f(r + 6)}" class="tile" stroke-width="1"/>${brand(ic, -r, -r, Math.round(r * 2))}` : `<circle r="${f(r + 2)}" fill="${langColor(l)}"/>`
    const lab = c.labels === 'none' ? '' : `<text y="${f(r + 20)}" text-anchor="middle" class="fg" font-size="11" font-weight="700">${esc(clip(l, 14))}</text>${c.labels === 'name + %' ? `<text y="${f(r + 33)}" text-anchor="middle" class="muted" font-size="10">${share.toFixed(0)}%</text>` : ''}`
    // start spot as an attribute (still right with motion off); the keyframes move relative to it
    body.push(`<g class="${id}"><g transform="translate(${f(x0)} ${f(y0)})">${planet}${lab}</g></g>`)
  })
  const fc = face(o.style, { seed: p.login, x: cx - 50, y: cy - 54, size: 100, mood: o.mood, dur: 12, options: o.options, looks: [[0, -0.8, 0.2], [25, 0, 0.5], [50, 0.8, 0.2], [75, 0, -0.4], [100, -0.8, 0.2]] })
  css.push(fc.css); body.push(`<circle cx="${f(cx)}" cy="${f(cy - 4)}" r="64" class="acc" opacity=".1"/>` + fc.svg)
  if (!langs.length) body.push(`<text x="${f(cx)}" y="${H - 20}" text-anchor="middle" class="muted" font-size="13">No languages yet</text>`)
  return card(W, H, `<title>${esc(p.name)}'s languages: ${langs.map((x) => x.l).join(', ')}</title>` + body.join('\n'), css.join('\n'), o, `Languages orbiting ${p.name}'s character: ${langs.map((x) => `${x.l} ${x.pct.toFixed(0)}%`).join(', ')}.`)
}

/** Repos as a city skyline: building height from stars, windows flicker on, your character walks the street. */
export function skylineCard(p, o) {
  begin('sky' + p.login)
  const c = cfg(o, 'skyline')
  const W = o.width, H = 270, ground = H - 50, css = [], body = []
  const n = c.count === 'auto' ? Math.min(10, Math.max(3, Math.floor((W - 40) / 80))) : +c.count
  const repos = pickRepos(p, o, c.by).slice(0, n)
  const val = (r) => (c.by === 'forks' ? r.forks : r.stars)
  const max = Math.max(1, ...repos.map(val))
  const sky = { day: ['#ffd166', .85], sunset: ['#ff8c61', .9], night: ['#e8e6f0', .9] }[c.sky] ?? ['#ffd166', .85]
  if (c.sky === 'sunset') body.push(`<rect x="1" y="1" width="${W - 2}" height="${ground}" rx="17" fill="#ff8c61" opacity=".08"/>`)
  if (c.sky === 'night') for (let i = 0; i < 18; i++) body.push(`<circle cx="${f(20 + ((i * 131) % (W - 40)))}" cy="${f(56 + ((i * 47) % 70))}" r="1.3" class="muted" opacity=".6"/>`)
  body.push(heading(c.title || `${p.name.split(' ')[0]}'s city of code`, 24) + `<text x="${W - 24}" y="38" text-anchor="end" class="muted" font-size="12">taller = more ${c.by}</text>`)
  body.push(`<circle cx="${W / 2}" cy="76" r="16" fill="${sky[0]}" opacity="${sky[1]}"/>`)
  const bw = Math.min(70, (W - 48) / Math.max(1, repos.length) - 10), gap = ((W - 48) - bw * repos.length) / Math.max(1, repos.length - 1)
  css.push('@keyframes rise{0%{transform:scaleY(0)}100%{transform:scaleY(1)}}.rise{transform:scaleY(0);transform-origin:50% 100%;animation:rise .8s cubic-bezier(.3,1.3,.5,1) forwards}')
  css.push('@keyframes win{0%,100%{opacity:.25}50%{opacity:1}}')
  repos.forEach((r, i) => {
    const h = 40 + (Math.log10(1 + val(r)) / Math.log10(1 + max)) * (ground - 120), x = 24 + i * (bw + gap), y = ground - h
    const col = r.language ? langColor(r.language) : '#9a93a8'
    let wins = ''
    for (let wy = y + 12; wy < ground - 14; wy += 14) for (let wx = x + 8; wx < x + bw - 10; wx += 13) {
      const d = ((wx * 7 + wy * 13) % 50) / 10
      wins += `<rect x="${f(wx)}" y="${f(wy)}" width="6" height="7" rx="1" fill="#fff6c2" style="animation:win ${f(2 + (d % 3))}s ${f(-d)}s ease-in-out infinite"/>`
    }
    body.push(`<g class="rise" style="animation-delay:${f(0.1 + i * 0.08)}s"><rect x="${f(x)}" y="${f(y)}" width="${f(bw)}" height="${f(h)}" rx="4" fill="${col}"/><rect x="${f(x)}" y="${f(y)}" width="${f(bw)}" height="${f(h)}" rx="4" fill="#000" opacity=".12"/>${wins}</g>`)
    body.push(`<text x="${f(x + bw / 2)}" y="${ground + 18}" text-anchor="middle" class="fg" font-size="10.5" font-weight="700">${esc(clip(r.name, Math.max(6, Math.floor((bw + gap - 4) / 6.2))))}</text><text x="${f(x + bw / 2)}" y="${f(y - 6)}" text-anchor="middle" class="muted" font-size="10.5">${c.by === 'forks' ? '⑂' : '★'} ${short(val(r))}</text>`)
  })
  body.push(`<rect x="0" y="${ground}" width="${W}" height="2" class="acc" opacity=".5"/>`)
  const s = 40, dur = 16
  const fc = face(o.style, { seed: p.login, x: 0, y: 0, size: s, mood: o.mood, dur, options: o.options, looks: [[0, 0.8, -0.3], [48, 0.8, -0.3], [52, -0.8, -0.3], [98, -0.8, -0.3], [100, 0.8, -0.3]] })
  css.push(fc.css, `@keyframes walk{0%{transform:translate(10px,${ground - s + 1}px)}50%{transform:translate(${W - s - 10}px,${ground - s + 1}px)}100%{transform:translate(10px,${ground - s + 1}px)}}.walk{animation:walk ${dur}s ease-in-out infinite}@keyframes hop{0%,100%{transform:translateY(0)}50%{transform:translateY(-3px)}}.hop{animation:hop .45s ease-in-out infinite}`)
  body.push(`<g class="walk"><g class="hop">${fc.svg}</g></g>`)
  return card(W, H, `<title>${esc(p.name)}'s repos as a skyline: ${repos.map((r) => r.name).join(', ')}</title>` + body.join('\n'), css.join('\n'), o, `Repositories drawn as buildings, taller for more ${c.by}: ${repos.map((r) => `${r.name} ${val(r)}`).join(', ')}.`)
}

/** A visitor interviews your character in speech bubbles. Uses the scene engine. */
export function chatCard(p, o) {
  const c = cfg(o, 'chat')
  const langs = topLangs(p, 3).map((x) => x.l), repo = pickRepos(p, o)[0]
  const q = (at, t) => ({ at, for: 2.2, who: 0, do: 'say', text: t }), a = (at, t, len = 2.6) => ({ at, for: len, who: 1, do: 'say', text: t })
  return renderScene({
    theme: o.theme, credit: o.credit, duration: 18, size: 96, gap: 220, width: o.width, title: c.title || `Ask ${p.name.split(' ')[0]} anything`,
    cast: [{ style: c.visitor || 'ghost', seed: 'visitor-' + p.login, name: 'Visitor' }, { style: o.style, seed: p.login, name: p.name.split(' ')[0], mood: o.mood, options: o.options }],
    beats: [
      q(0.3, 'Who are you? 👀'), a(2.6, clip(`I'm ${p.name}${p.location ? ' from ' + p.location : ''} 👋`, 40)),
      q(5.4, 'What do you build?'), a(7.7, clip(repo ? `${repo.name}, ★ ${short(repo.stars)} ✨` : 'Lots of small tools ✨', 40)),
      q(10.5, 'Favourite stack?'), a(12.8, clip(langs.length ? langs.join(', ') + ' 💜' : 'Whatever fits 💜', 40)),
      { at: 15.6, for: 2.2, who: 0, do: 'mood', mood: 'love' }, q(15.6, 'Following you now!'), { at: 15.6, for: 2.2, who: 1, do: 'mood', mood: 'love' },
    ],
  })
}

export const CARDS = {
  header: { label: 'Header', desc: 'Greeting, roles and bio', file: 'livatar-header.svg', render: headerCard },
  stats: { label: 'Stats', desc: 'Stars, commits, PRs, issues', file: 'livatar-stats.svg', render: statsCard, half: true },
  langs: { label: 'Languages', desc: 'Bar, donut or list', file: 'livatar-languages.svg', render: langsCard, half: true },
  streak: { label: 'Streak', desc: 'Current and longest streak, contribution snake', file: 'livatar-streak.svg', render: streakCard },
  repos: { label: 'Top repos', desc: 'By stars, forks or recent', file: 'livatar-repos.svg', render: reposCard },
  currently: { label: 'Currently', desc: 'Working on, learning, listening', file: 'livatar-currently.svg', render: currentlyCard },
  activity: { label: 'Activity', desc: 'Recent PRs and releases in bubbles', file: 'livatar-activity.svg', render: activityCard },
  stack: { label: 'Tech stack', desc: 'Tool icons orbit your character', file: 'livatar-stack.svg', render: stackCard },
  achievements: { label: 'Achievements', desc: 'Collectible badges, RPG style', file: 'livatar-achievements.svg', render: achievementsCard },
  spotlight: { label: 'Spotlight', desc: 'One repo, big and shiny', file: 'livatar-spotlight.svg', render: spotlightCard },
  quote: { label: 'Quote', desc: 'Your motto in a speech bubble', file: 'livatar-quote.svg', render: quoteCard },
  goals: { label: 'Goals', desc: 'Progress bars toward your targets', file: 'livatar-goals.svg', render: goalsCard },
  links: { label: 'Links', desc: 'Your character points at each link', file: 'livatar-links.svg', render: linksCard },
  socials: { label: 'Socials', desc: 'Speech bubble + brand buttons', file: 'livatar-socials.svg', render: socialsCard },
  visitors: { label: 'Visitors', desc: 'Character holds a sign + live counter', file: 'livatar-visitors.svg', render: visitorsCard },
  wrapped: { label: '🎁 Wrapped', desc: 'NEW · your year in review, story style', featured: true, file: 'livatar-wrapped.svg', render: wrappedCard },
  terminal: { label: 'Terminal', desc: 'whoami, ls, cat stack', file: 'livatar-terminal.svg', render: terminalCard },
  rpg: { label: 'RPG sheet', desc: 'Level, class and stats', file: 'livatar-rpg.svg', render: rpgCard },
  orbit: { label: 'Universe', desc: 'Languages orbit as planets', file: 'livatar-orbit.svg', render: orbitCard },
  skyline: { label: 'Skyline', desc: 'Repos as a city', file: 'livatar-skyline.svg', render: skylineCard },
  chat: { label: 'Chat', desc: 'A visitor interviews you', file: 'livatar-chat.svg', render: chatCard },
  footer: { label: 'Footer', desc: 'A crowd waves goodbye', file: 'livatar-footer.svg', render: footerCard },
}

/** One-click card sets. Order = order on the page and in the README. */
export const TEMPLATES = {
  Classic: { desc: 'Header, stats, languages, repos', cards: ['header', 'stats', 'langs', 'repos', 'socials', 'footer'] },
  'Full profile': { desc: 'Everything a profile needs, in order', cards: ['header', 'currently', 'stack', 'stats', 'langs', 'streak', 'repos', 'activity', 'achievements', 'links', 'visitors'], look: { headings: true } },
  Streaker: { desc: 'Streak, activity and stats', cards: ['header', 'streak', 'stats', 'langs', 'activity'] },
  Hacker: { desc: 'Terminal session + city of repos', cards: ['terminal', 'skyline', 'streak', 'socials'], look: { theme: 'dark', accent: '#1f9d55' } },
  'RPG hero': { desc: 'Character sheet and loot', cards: ['rpg', 'achievements', 'repos', 'footer'], look: { accent: '#e8743b' } },
  Space: { desc: 'Languages and tools in orbit', cards: ['header', 'orbit', 'stack', 'stats', 'socials'], look: { accent: '#2f81f7' } },
  Chatty: { desc: 'A visitor interviews you', cards: ['chat', 'currently', 'stats', 'langs', 'links'], look: { accent: '#d63384' } },
  City: { desc: 'Repos become a skyline', cards: ['header', 'skyline', 'langs', 'footer'], look: { accent: '#0aa5a5' } },
  'Year in review': { desc: 'Wrapped + streak + achievements', cards: ['wrapped', 'streak', 'achievements', 'visitors'], look: { accent: '#d63384' } },
  Minimal: { desc: 'Just the header and links', cards: ['header', 'links'], look: { frame: 'outline' } },
  'Open source maintainer': { desc: 'Spotlight, activity, goals, sponsors', cards: ['header', 'spotlight', 'stats', 'activity', 'goals', 'links'], look: { accent: '#1f883d', frame: 'gradient' } },
  'Job seeker': { desc: 'Who you are, stack, projects, contact', cards: ['header', 'currently', 'stack', 'repos', 'achievements', 'links'], look: { accent: '#2f81f7', frame: 'soft', headings: true } },
  Student: { desc: 'Learning, goals and streak', cards: ['header', 'currently', 'goals', 'streak', 'langs', 'quote'], look: { accent: '#e8743b', frame: 'soft', font: 'rounded' } },
  Designer: { desc: 'Soft, rounded and colourful', cards: ['header', 'quote', 'stack', 'spotlight', 'links'], look: { accent: '#d63384', frame: 'soft', font: 'rounded' } },
  'Data nerd': { desc: 'Every number, every chart', cards: ['stats', 'langs', 'streak', 'goals', 'achievements', 'wrapped'], look: { accent: '#0aa5a5', frame: 'sharp', font: 'mono', co: { stats: { set: 'custom', pick: 'stars, commits, prs, issues, reviews, releases, followers, repos, forks, streak, best, days', layout: 'big' }, langs: { layout: 'donut' }, streak: { layout: 'both' } } } },
  Neon: { desc: 'Dark, glowing, terminal-ish', cards: ['header', 'terminal', 'streak', 'orbit', 'links'], look: { theme: 'dark', accent: '#00e5ff', frame: 'glow', font: 'mono' } },
  Cozy: { desc: 'Warm, calm, a good quote', cards: ['header', 'currently', 'quote', 'stats', 'langs', 'footer'], look: { accent: '#c2703d', frame: 'soft', font: 'serif' } },
  Holiday: { desc: 'Snow, Wrapped and a goodbye crowd', cards: ['header', 'wrapped', 'streak', 'footer'], look: { accent: '#d62828', frame: 'gradient', co: { header: { season: 'snow' }, wrapped: { season: 'snow' } } } },
  'Spooky': { desc: 'Halloween look for October', cards: ['header', 'rpg', 'achievements', 'socials'], look: { theme: 'dark', accent: '#ff7518', frame: 'glow', co: { header: { season: 'spooky' } } } },
  Showcase: { desc: 'Spotlight a project + goals', cards: ['header', 'spotlight', 'repos', 'goals', 'links'], look: { accent: '#e8743b' } },
  Everything: { desc: 'Every card', cards: Object.keys({ header: 1, quote: 1, currently: 1, spotlight: 1, goals: 1, terminal: 1, rpg: 1, stats: 1, langs: 1, streak: 1, orbit: 1, stack: 1, skyline: 1, repos: 1, activity: 1, achievements: 1, wrapped: 1, chat: 1, links: 1, socials: 1, visitors: 1, footer: 1 }) },
}

// ---------- README badges (shields.io and friends) ----------

export const BADGE_STYLES = ['flat', 'flat-square', 'plastic', 'for-the-badge', 'social']
const sh = 'https://img.shields.io/'
const q = (b, extra = {}) => { const u = new URLSearchParams({ style: b.style, ...(b.color ? { color: b.color.replace('#', '') } : {}), ...(b.labelColor ? { labelColor: b.labelColor.replace('#', '') } : {}), ...(b.logo ? { logo: extra.logo ?? 'github', logoColor: 'white' } : {}), ...extra.q }); if (!b.logo || !extra.logo) u.delete('logo'), u.delete('logoColor'); if (b.logo && extra.logo) { u.set('logo', extra.logo); u.set('logoColor', 'white') } return '?' + u.toString() }
/** Every badge: { id, group, label, needs, img(fields, opts), href(fields) }. */
export const BADGE_LIST = [
  // profile
  { id: 'followers', group: 'Profile', label: 'Followers', needs: ['user'], img: (c, b) => `${sh}github/followers/${c.user}${q(b, { logo: 'github', q: { label: 'Followers' } })}`, href: (c) => `https://github.com/${c.user}?tab=followers` },
  { id: 'userstars', group: 'Profile', label: 'Total stars', needs: ['user'], img: (c, b) => `${sh}github/stars/${c.user}${q(b, { logo: 'github', q: { label: 'Stars' } })}`, href: (c) => `https://github.com/${c.user}?tab=repositories` },
  { id: 'views', group: 'Profile', label: 'Profile views (komarev)', needs: ['user'], img: (c, b) => `https://komarev.com/ghpvc/?username=${encodeURIComponent(c.user)}&style=${b.style === 'social' ? 'flat' : b.style}&color=${(b.color || '7f5af0').replace('#', '')}&label=Profile+views`, href: (c) => `https://github.com/${c.user}` },
  { id: 'sponsors', group: 'Profile', label: 'GitHub Sponsors', needs: ['user'], img: (c, b) => `${sh}github/sponsors/${c.user}${q(b, { logo: 'githubsponsors', q: { label: 'Sponsors' } })}`, href: (c) => `https://github.com/sponsors/${c.user}` },
  // repo
  { id: 'stars', group: 'Repository', label: 'Stars', needs: ['repo'], img: (c, b) => `${sh}github/stars/${c.repo}${q(b, { logo: 'github' })}`, href: (c) => `https://github.com/${c.repo}/stargazers` },
  { id: 'forks', group: 'Repository', label: 'Forks', needs: ['repo'], img: (c, b) => `${sh}github/forks/${c.repo}${q(b, { logo: 'github' })}`, href: (c) => `https://github.com/${c.repo}/fork` },
  { id: 'watchers', group: 'Repository', label: 'Watchers', needs: ['repo'], img: (c, b) => `${sh}github/watchers/${c.repo}${q(b, { logo: 'github' })}`, href: (c) => `https://github.com/${c.repo}/watchers` },
  { id: 'issues', group: 'Repository', label: 'Open issues', needs: ['repo'], img: (c, b) => `${sh}github/issues/${c.repo}${q(b)}`, href: (c) => `https://github.com/${c.repo}/issues` },
  { id: 'prs', group: 'Repository', label: 'Open PRs', needs: ['repo'], img: (c, b) => `${sh}github/issues-pr/${c.repo}${q(b)}`, href: (c) => `https://github.com/${c.repo}/pulls` },
  { id: 'contributors', group: 'Repository', label: 'Contributors', needs: ['repo'], img: (c, b) => `${sh}github/contributors/${c.repo}${q(b)}`, href: (c) => `https://github.com/${c.repo}/graphs/contributors` },
  { id: 'lastcommit', group: 'Repository', label: 'Last commit', needs: ['repo'], img: (c, b) => `${sh}github/last-commit/${c.repo}${q(b)}`, href: (c) => `https://github.com/${c.repo}/commits` },
  { id: 'activity', group: 'Repository', label: 'Commit activity', needs: ['repo'], img: (c, b) => `${sh}github/commit-activity/m/${c.repo}${q(b)}`, href: (c) => `https://github.com/${c.repo}/pulse` },
  { id: 'release', group: 'Repository', label: 'Latest release', needs: ['repo'], img: (c, b) => `${sh}github/v/release/${c.repo}${q(b)}`, href: (c) => `https://github.com/${c.repo}/releases` },
  { id: 'downloads', group: 'Repository', label: 'Release downloads', needs: ['repo'], img: (c, b) => `${sh}github/downloads/${c.repo}/total${q(b)}`, href: (c) => `https://github.com/${c.repo}/releases` },
  { id: 'license', group: 'Repository', label: 'License', needs: ['repo'], img: (c, b) => `${sh}github/license/${c.repo}${q(b)}`, href: (c) => `https://github.com/${c.repo}/blob/HEAD/LICENSE` },
  { id: 'toplang', group: 'Repository', label: 'Top language', needs: ['repo'], img: (c, b) => `${sh}github/languages/top/${c.repo}${q(b)}`, href: (c) => `https://github.com/${c.repo}` },
  { id: 'langcount', group: 'Repository', label: 'Language count', needs: ['repo'], img: (c, b) => `${sh}github/languages/count/${c.repo}${q(b)}`, href: (c) => `https://github.com/${c.repo}` },
  { id: 'codesize', group: 'Repository', label: 'Code size', needs: ['repo'], img: (c, b) => `${sh}github/languages/code-size/${c.repo}${q(b)}`, href: (c) => `https://github.com/${c.repo}` },
  { id: 'reposize', group: 'Repository', label: 'Repo size', needs: ['repo'], img: (c, b) => `${sh}github/repo-size/${c.repo}${q(b)}`, href: (c) => `https://github.com/${c.repo}` },
  { id: 'created', group: 'Repository', label: 'Created', needs: ['repo'], img: (c, b) => `${sh}github/created-at/${c.repo}${q(b)}`, href: (c) => `https://github.com/${c.repo}` },
  { id: 'ci', group: 'Repository', label: 'CI status', needs: ['repo', 'workflow'], img: (c, b) => `${sh}github/actions/workflow/status/${c.repo}/${c.workflow}${q(b, { logo: 'githubactions' })}`, href: (c) => `https://github.com/${c.repo}/actions` },
  // packages
  { id: 'npmv', group: 'Packages', label: 'npm version', needs: ['npm'], img: (c, b) => `${sh}npm/v/${c.npm}${q(b, { logo: 'npm' })}`, href: (c) => `https://www.npmjs.com/package/${c.npm}` },
  { id: 'npmdw', group: 'Packages', label: 'npm weekly downloads', needs: ['npm'], img: (c, b) => `${sh}npm/dw/${c.npm}${q(b, { logo: 'npm' })}`, href: (c) => `https://www.npmjs.com/package/${c.npm}` },
  { id: 'npmdm', group: 'Packages', label: 'npm monthly downloads', needs: ['npm'], img: (c, b) => `${sh}npm/dm/${c.npm}${q(b, { logo: 'npm' })}`, href: (c) => `https://www.npmjs.com/package/${c.npm}` },
  { id: 'npmdt', group: 'Packages', label: 'npm total downloads', needs: ['npm'], img: (c, b) => `${sh}npm/dt/${c.npm}${q(b, { logo: 'npm' })}`, href: (c) => `https://www.npmjs.com/package/${c.npm}` },
  { id: 'bundle', group: 'Packages', label: 'Bundle size (minzip)', needs: ['npm'], img: (c, b) => `${sh}bundlephobia/minzip/${c.npm}${q(b)}`, href: (c) => `https://bundlephobia.com/package/${c.npm}` },
  { id: 'jsdelivr', group: 'Packages', label: 'jsDelivr hits', needs: ['npm'], img: (c, b) => `${sh}jsdelivr/npm/hm/${c.npm}${q(b, { logo: 'jsdelivr' })}`, href: (c) => `https://www.jsdelivr.com/package/npm/${c.npm}` },
  { id: 'pypiv', group: 'Packages', label: 'PyPI version', needs: ['pypi'], img: (c, b) => `${sh}pypi/v/${c.pypi}${q(b, { logo: 'pypi' })}`, href: (c) => `https://pypi.org/project/${c.pypi}/` },
  { id: 'pypidm', group: 'Packages', label: 'PyPI downloads', needs: ['pypi'], img: (c, b) => `${sh}pypi/dm/${c.pypi}${q(b, { logo: 'pypi' })}`, href: (c) => `https://pypi.org/project/${c.pypi}/` },
  { id: 'pyver', group: 'Packages', label: 'Python versions', needs: ['pypi'], img: (c, b) => `${sh}pypi/pyversions/${c.pypi}${q(b, { logo: 'python' })}`, href: (c) => `https://pypi.org/project/${c.pypi}/` },
  { id: 'cratesv', group: 'Packages', label: 'crates.io version', needs: ['crate'], img: (c, b) => `${sh}crates/v/${c.crate}${q(b, { logo: 'rust' })}`, href: (c) => `https://crates.io/crates/${c.crate}` },
  { id: 'cratesd', group: 'Packages', label: 'crates.io downloads', needs: ['crate'], img: (c, b) => `${sh}crates/d/${c.crate}${q(b, { logo: 'rust' })}`, href: (c) => `https://crates.io/crates/${c.crate}` },
  { id: 'docker', group: 'Packages', label: 'Docker pulls', needs: ['docker'], img: (c, b) => `${sh}docker/pulls/${c.docker}${q(b, { logo: 'docker' })}`, href: (c) => `https://hub.docker.com/r/${c.docker}` },
  { id: 'gem', group: 'Packages', label: 'Gem version', needs: ['gem'], img: (c, b) => `${sh}gem/v/${c.gem}${q(b, { logo: 'rubygems' })}`, href: (c) => `https://rubygems.org/gems/${c.gem}` },
  { id: 'vscode', group: 'Packages', label: 'VS Code installs', needs: ['vscode'], img: (c, b) => `${sh}visual-studio-marketplace/i/${c.vscode}${q(b, { logo: 'visualstudiocode' })}`, href: (c) => `https://marketplace.visualstudio.com/items?itemName=${c.vscode}` },
  // social
  { id: 'xfollow', group: 'Social', label: 'X / Twitter follow', needs: ['x'], img: (c, b) => `${sh}twitter/follow/${c.x}${q(b, { logo: 'x', q: { label: 'Follow' } })}`, href: (c) => `https://x.com/${c.x}` },
  { id: 'youtube', group: 'Social', label: 'YouTube subscribers', needs: ['youtube'], img: (c, b) => `${sh}youtube/channel/subscribers/${c.youtube}${q(b, { logo: 'youtube' })}`, href: (c) => `https://www.youtube.com/channel/${c.youtube}` },
  { id: 'discord', group: 'Social', label: 'Discord online', needs: ['discord'], img: (c, b) => `${sh}discord/${c.discord}${q(b, { logo: 'discord' })}`, href: (c) => c.discordInvite || 'https://discord.com' },
  { id: 'reddit', group: 'Social', label: 'Subreddit', needs: ['subreddit'], img: (c, b) => `${sh}reddit/subreddit-subscribers/${c.subreddit}${q(b, { logo: 'reddit' })}`, href: (c) => `https://reddit.com/r/${c.subreddit}` },
  { id: 'linkedin', group: 'Social', label: 'LinkedIn', needs: ['linkedin'], img: (c, b) => `${sh}badge/LinkedIn-0A66C2${q({ ...b, color: '' }, { logo: 'linkedin' })}`, href: (c) => `https://www.linkedin.com/in/${c.linkedin}` },
  { id: 'website', group: 'Social', label: 'Website', needs: ['website'], img: (c, b) => `${sh}badge/Website-${encodeURIComponent(c.website.replace(/^https?:\/\//, '').replace(/-/g, '--').replace(/\/$/, ''))}-${(b.color || '7f5af0').replace('#', '')}${q({ ...b, color: '' }, { logo: 'googlechrome' })}`, href: (c) => (/^https?:/.test(c.website) ? c.website : 'https://' + c.website) },
  { id: 'email', group: 'Social', label: 'Email', needs: ['email'], img: (c, b) => `${sh}badge/Email-me-EA4335${q({ ...b, color: '' }, { logo: 'gmail' })}`, href: (c) => `mailto:${c.email}` },
  { id: 'coffee', group: 'Social', label: 'Buy me a coffee', needs: ['coffee'], img: (c, b) => `${sh}badge/Buy_me_a_coffee-FFDD00${q({ ...b, color: '' }, { logo: 'buymeacoffee', q: { logoColor: 'black' } })}`, href: (c) => `https://www.buymeacoffee.com/${c.coffee}` },
  { id: 'kofi', group: 'Social', label: 'Ko-fi', needs: ['kofi'], img: (c, b) => `${sh}badge/Ko--fi-support-FF5E5B${q({ ...b, color: '' }, { logo: 'kofi' })}`, href: (c) => `https://ko-fi.com/${c.kofi}` },
]
/** Tech-stack badges (one per tool) built from icon names: react, docker, figma… */
export const stackBadges = (tools, b) => tools.filter((t) => ICONS[t]).map((t) => {
  const [title, hex] = ICONS[t]
  return { label: title, img: `${sh}badge/${encodeURIComponent(title.replace(/-/g, '--').replace(/_/g, '__'))}-${hex}?style=${b.style === 'social' ? 'flat' : b.style}&logo=${t}&logoColor=white`, href: '#' }
})
/** Markdown/HTML for the chosen badges. bs = { on: {id: true}, style, color, labelColor, logo, align, fields, stack } */
export function badgesMd(bs) {
  const b = { style: bs.style || 'for-the-badge', color: bs.color || '', labelColor: bs.labelColor || '', logo: bs.logo !== false }
  const c = bs.fields ?? {}
  const imgs = []
  for (const x of BADGE_LIST) if (bs.on?.[x.id] && x.needs.every((k) => c[k])) imgs.push(`<a href="${esc(x.href(c))}"><img src="${esc(x.img(c, b))}" alt="${esc(x.label)}"></a>`)
  const tools = String(bs.stack || '').split(',').map((t) => t.trim().toLowerCase().replace(/[^a-z0-9]/g, '')).filter(Boolean)
  const stack = stackBadges(tools, b).map((s) => `<img src="${esc(s.img)}" alt="${esc(s.label)}">`)
  const al = bs.align || 'center'
  const out = []
  if (imgs.length) out.push(`<p align="${al}">\n  ${imgs.join('\n  ')}\n</p>`)
  if (stack.length) out.push(`<p align="${al}">\n  ${stack.join('\n  ')}\n</p>`)
  return out.join('\n\n')
}

// ---------- kit settings → card options (shared by the page and the GitHub Action) ----------

const list = (s) => String(s || '').split(',').map((x) => x.trim()).filter(Boolean)
export function kitOptions(st, kindKey = st.kindKey || 'kind') {
  const co = JSON.parse(JSON.stringify(st.co ?? {}))
  // older kits kept a few card settings at the top level
  if (st.repoCount && !co.repos?.count) (co.repos ??= {}).count = String(st.repoCount)
  if (st.langCount && !co.langs?.count) (co.langs ??= {}).count = String(st.langCount)
  if (st.langIcons === false && co.langs?.icons == null) (co.langs ??= {}).icons = false
  return {
    style: st.style ?? 'memoji', mood: st.mood ?? 'happy', options: st.kind ? { [kindKey]: st.kind } : undefined, repoStyle: st.repoStyle ?? 'animal',
    theme: st.theme ?? 'auto', accent: st.accent ?? '#7f5af0', frame: st.frame ?? 'rounded', font: st.font ?? 'system', width: +(st.width ?? 840), half: st.half ?? true, credit: st.credit !== false, headings: !!st.headings,
    greeting: st.greeting ?? '', roles: list(st.roles ?? 'Developer'), socialsLine: st.socialsLine ?? '', extraSocials: list(st.extra).map((i) => ({ icon: i.toLowerCase().replace(/[^a-z0-9]/g, ''), text: i })),
    includeForks: !!st.forks, hideRepos: list(st.hide), co, badges: st.badges,
  }
}

const HEADINGS = { spotlight: '📌 Projects', quote: '', goals: '🎯 Goals', header: '', currently: '🌱 Right now', stack: '🛠 Tech stack', stats: '📊 GitHub stats', langs: '', streak: '🔥 Streak', repos: '📌 Projects', activity: '⚡ Recent activity', achievements: '🏆 Achievements', links: '🤝 Connect', socials: '🤝 Connect', visitors: '', wrapped: '🎁 My year', terminal: '', rpg: '🎮 Character sheet', orbit: '🪐 Languages', skyline: '🏙 Repos', chat: '', footer: '' }

/** The profile README.md that shows the chosen cards. */
export function profileReadme(p, o, on, dir = 'assets', order = Object.keys(CARDS)) {
  const img = (k, w = '100%') => `<img src="${dir}/${CARDS[k].file}" alt="${esc(CARDS[k].label)} for ${esc(p.name)}" width="${w}">`
  const keys = order.filter((k) => on[k] && CARDS[k])
  const out = []
  let lastH = ''
  const h = (k) => { const t = o.headings && HEADINGS[k]; if (t && t !== lastH) { out.push(`### ${t}`); lastH = t } }
  const bmd = o.badges?.enabled ? badgesMd(o.badges) : ''
  for (const k of keys) {
    if (k === 'langs' && keys.includes('stats') && o.half) continue // printed with stats
    h(k)
    if (k === 'stats' && keys.includes('langs') && o.half) { out.push(`<p align="center">\n  ${img('stats', '49%')}\n  ${img('langs', '49%')}\n</p>`); continue }
    if (k === 'socials' || k === 'links') {
      const links = socialLinks(p, o)
      out.push(`<p align="center">\n  ${img(k)}\n  <br>\n  ${links.map((l) => `<a href="${esc(l.url || '#')}">${esc(l.text || l.icon)}</a>`).join(' · ')}\n</p>`)
      continue
    }
    if (k === 'visitors' && cfg(o, 'visitors').live) {
      out.push(`<p align="center">\n  ${img(k)}\n  <br>\n  <img src="https://komarev.com/ghpvc/?username=${encodeURIComponent(p.login)}&label=Visitors&color=${(o.accent || '#7f5af0').replace('#', '')}&style=flat" alt="Visitor count">\n</p>`)
      continue
    }
    out.push(`<p align="center">\n  ${img(k)}\n</p>`)
    if (k === 'header' && bmd) { out.push(bmd) }
  }
  if (bmd && !keys.includes('header')) out.unshift(bmd)
  if (o.credit !== false) out.push(`<sub>Animated cards made with <a href="https://nuhmanpk.github.io/livatar/readme/">livatar README studio</a>.</sub>`)
  return out.join('\n\n') + '\n'
}

// ---------- gallery: real profiles using livatar (add yours with a PR) ----------
export const GALLERY = [
  { login: 'nuhmanpk', note: 'Made livatar' },
]
