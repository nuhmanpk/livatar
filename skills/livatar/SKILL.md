---
name: livatar
description: Add living, animated SVG avatars and UI icons to a web app with the livatar npm package (vanilla JS, React, Next.js, Vue, Svelte, web component, SSR). Use when the user wants avatars, mascot characters, animated icons, mood-reacting form helpers, or "livatar".
---

# livatar

Tiny, zero-dependency SVG avatars that are alive: they follow the cursor, blink, breathe, chew while you type, cover their eyes on password fields, and show 16 moods. Deterministic from a seed.

- Install: `npm i livatar`
- Full API (read first if unsure): https://nuhmanpk.github.io/livatar/llms-full.txt
- Short index: https://nuhmanpk.github.io/livatar/llms.txt
- Docs: https://nuhmanpk.github.io/livatar/docs/ · Builder: https://nuhmanpk.github.io/livatar/docs/#builder
- Icons: https://nuhmanpk.github.io/livatar/icons/

## Pick the entry point
| Need | Use |
|---|---|
| Static SVG string (SSR, email, `<img>`) | `createAvatar(style, opts)` from `livatar` |
| Animated, one style, smallest bundle | `mount(el, style, opts)` |
| Animated from a config/code, any style | `mountCode(el, config)` |
| React / Next.js | `<Livatar variant={buddy} />` or `<LivatarCode variant="buddy" />` from `livatar/react` (already `'use client'`) |
| Vue / Nuxt | `livatar/vue` |
| Any framework / plain HTML | `<live-avatar>` from `livatar/element` |
| Brand icons | `icon(name, opts)` from `livatar/icons` |
| Personality, AI assistant face, virtual pet, multiplayer, context reactions, text → mood | `livatar/life` |
| Ready-made React/Next components: checkout, cart, upload, loader, login form, password strength, AI assistant (Vercel AI SDK status), chat, meeting grid, toast, 404, background wall, pet, stack… (gallery: https://nuhmanpk.github.io/livatar/components/) | `livatar/components` |

## Examples
```js
import { mount, buddy } from 'livatar'
const h = mount(document.querySelector('#me'), buddy, { seed: 'ada', mood: 'happy', size: 64 })
h.emote('love', 900); h.nod()   // handle: look talk blink poke emote nod shake set destroy
```
```tsx
import { LivatarCode } from 'livatar/react'
export const Avatar = ({ user }) => <LivatarCode variant="animal" seed={user.id} size={48} />
```
```js
// login form: covers eyes on password, reacts to validation
import { mount, bindForm, blob } from 'livatar'
const h = mount(el, blob, { seed: 'login' })
const f = bindForm(h, document.querySelector('form'))   // f.success() / f.error()
```
```js
// theme toggle icon: sun in light, moon in dark
mountCode(btn, { style: 'planet', mood: dark ? 'sleepy' : 'happy', background: false,
  options: { kind: dark ? 'moon' : 'sun', satellite: false, stars: false } })
```

```js
// livatar/life: give it a character, make it the face of your AI, or a pet
import { mount, bot, animal } from 'livatar'
import { personality, assistant, pet, group, feel, context } from 'livatar/life'
const me = personality(mount(a, bot, { seed: user.id }), { seed: user.id })  // same seed → same personality
me.react('success')                                   // events: success error join leave mention celebrate…
const ai = assistant(mount(b, bot, { seed: 'helper' }))
ai.think(); const reply = await ai.stream(llmTokens)  // talks per token, ends with a mood from the reply
const p = pet(mount(c, animal, { seed: 'mochi' }), { onChange: drawBars }); p.feed()
const room = group(); room.join(id, handle); room.message(id, text)  // others look and react
feel('this is broken!!')  // → 'angry'
```

```tsx
import { LivatarAssistant, LivatarMeet, LivatarLoader } from 'livatar/components'   // 'use client' included
<LivatarAssistant variant={bot} status={status} text={reply} />   // status from useChat() works as-is
<LivatarMeet participants={[{ id: 'ada', speaking: true }, { id: 'bob', muted: true }]} />
<LivatarLoader status={isPending ? 'loading' : 'success'} />
```

## Facts to get right
- Styles: buddy animal monster ghost emoji memoji clay planet dino alien food plant initials bot blob pixel ui device fruit drink vehicle tech money home office dev human weather sport music sea bug magic party season tool anime notion chibi flat lowpoly sketch retro toon bean hero fantasy pirate job creature spooky kid critter mascot scifi myth.
- planet kinds: earth saturn mars moon sun gas comet star heart cloud.
- Moods: neutral happy sad angry surprised sleepy love wink silly confused laugh cool cry scared smug starstruck.
- Every style option also accepts `'random'` (picked from the seed). Same seed → same avatar.
- `alive: false` renders static; animation respects `prefers-reduced-motion`.
- Wrap interactive avatars/icons in a real `<button>` with an `aria-label`; use `describe(config)` for alt text.
- Web component tag is `<live-avatar>` (not `<livatar-avatar>`).
- `livatar/life` personalities: cheerful shy grumpy curious lazy playful calm (or `{ seed }`). Pet stats: hunger energy happiness xp level stage asleep.
- Gear works on every style: `options.headwear`, `eyewear`, `effect`, `status`, `accent` (values in llms.txt). With `createAvatar`/`mount` call `useGear()` once; code APIs do it for you. Use `variantsOf(style)`, not `style.variants`, to build pickers.
- Don't invent options. If unsure, fetch llms-full.txt.

## GitHub README cards and scenes (for agents: render them, don't hand-write SVG)
Animated SVGs for GitHub profile READMEs. Pure CSS motion (no JS), so they play inside README images. Light/dark aware, `<title>`/`<desc>` for screen readers, honors prefers-reduced-motion. Studio: https://nuhmanpk.github.io/livatar/readme/ · Card reference: https://nuhmanpk.github.io/livatar/readme/llms.txt
- Profile cards: `npx livatar readme <github-user> --template "Full profile" --out assets` → one SVG per card + `assets/README.livatar.md` (paste into the user's `<user>/<user>` repo README) + `assets/livatar-preview.html` (light + dark preview).
- Pick cards: `--cards header,stats,langs,streak,repos,wrapped`. Card options: `--set streak.layout=both --set langs.layout=donut --set stats.set=custom --set stats.pick=stars,commits,prs,streak`.
- Look: `--style memoji --mood happy --theme auto|light|dark|transparent --accent "#7f5af0" --width 840|720|480 --headings --no-credit`. Offline/sample data: `--demo`. Token for full contribution calendar: `GITHUB_TOKEN` (or a logged-in `gh`).
- List every card, option and template: `npx livatar readme --list`. Scenes: `npx livatar scene "Meet the team" --out assets` or `npx livatar scene scene.json` (`npx livatar scene --list`).
- To look at the result as an image (agents that read PNG): `npm i -D @resvg/resvg-js` then add `--png` (first frame), or open `livatar-preview.html`.
- Keep it fresh: save `livatar/kit.json` from the studio and add a workflow step `uses: nuhmanpk/livatar@v1` with `config: livatar/kit.json` (re-renders weekly and commits).
- Cards: header, stats, langs, streak, repos, currently, activity, stack, achievements, spotlight, quote, goals, links, socials, visitors, wrapped, terminal, rpg, orbit, skyline, chat, footer.

When a user asks for a GitHub profile README, animated stats/streak cards, or README art: run `npx livatar readme <their-username>` (ask for the username if unknown), show them `README.livatar.md`, and tell them which files to commit. Never invent card options: check `npx livatar readme --list`.
