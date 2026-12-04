# Changelog

## Unreleased

### README studio
- **New cards**: Streak (current/longest with date ranges, or a contribution grid your character walks along), Currently (mood changes per line), Activity (recent PRs/releases in bubbles), Tech stack (orbiting tool icons), Links (character points at each), Visitors (sign + live counter), Achievements (livatar characters as collectible badges), Wrapped (year in review story), Spotlight, Quote, Goals.
- **Per-card settings** for every card (layouts, sorting, counts, titles, moods, seasons), stats with commits/PRs/issues and a custom picker, languages as bar/donut/list, a fixed Universe card (nothing leaves the card or collides).
- **Badges step**: 40+ shields.io badges (profile, repo, packages, social, tech stack) with style, colour, logo and alignment.
- **Variants**: card frames (rounded, soft, sharp, gradient, outline, glow) and fonts; 20 templates.
- Step-by-step panel, Light / Dark / Both and Desktop / Phone previews with a small-text warning, org team scenes, seasonal scenes, gallery.
- Every SVG gets `<desc>` text and stays readable with reduced motion; a small "made with livatar" line (opt out).
- `npx livatar readme <user>` and `npx livatar scene <preset>` render cards locally (for agents too); `/readme/llms.txt` lists every card and option.
- GitHub Action: `uses: nuhmanpk/livatar@v1`.

## 0.6.0

### New
- **Gear for every style**: `headwear` (23 hats and headpieces), `eyewear` (13), `effect` (15: sparkles, hearts, zzz, snow, blush, freckles, moustache, glow, rainbow, fire…), `status` corner badges (online, away, busy, offline, verified, star, live, new) and `accent` color. Placement follows each style's own eyes, so a crown sits on a fruit as well as on a memoji. Styles can fine-tune with `gearFit`.
- **More colors**: every color option (skin, hair, fur, eyes, clothes) gains extra choices in the pickers, and any hex works.
- **`variantsOf(style)`**: every choice a style offers (its own, extra colors, gear). Use it instead of `style.variants` for pickers.
- **`useGear()`**: turns gear on for `createAvatar`/`mount`. Code APIs (`render`, `mountCode`, `LivatarCode`, `<live-avatar>`) turn it on for you, so single-style bundles stay small.
- Site header: a living notion character (new face each visit) next to GitHub that opens the characters page.

### Performance
- SMIL animations inside avatars (sparkles, floating notes, gear) pause when the avatar is off-screen or the user prefers reduced motion; before, they kept running in the background.
- The animation loop no longer allocates per avatar per frame (gaze target, aim closure, frame list), so pages with hundreds of faces create less garbage.
- Gear is opt-in for single-style bundles: `mount` + one style stays at ~34 KB.

### Compatibility
- Gear never reads the seeded random and defaults to `none`, and the extra colors are explicit-only, so every existing seed and code renders exactly as before.

### Fixed
- Avatars with the same seed but different options on one page (option previews, pickers) shared gradient and clip ids, so they all showed the first one's skin, hair and clothes colors. Ids now include the options.
- Tall headwear (horns, ears, party and wizard hats) is shrunk or lowered to stay inside the frame.
- `memoji`, `anime`, `sketch` and `retro` reused the frame's clip-path id for their head clip, so one SVG held two elements with the same id. The head shading now clips to the head as intended.

### Tests
- Render matrix: every style × every variant value × every mood is checked for balanced tags, leaked `NaN`/`undefined`, duplicate ids and out-of-range coordinates.

## 0.5.0

### New
- **Examples**: nine complete, mobile-ready websites at `/examples/`, each with its own identity: shop, SaaS landing page, analytics dashboard, social feed, team chat, kanban board, learning app, studio portfolio and neobank.
- **Calendar views**: `LivatarWeekStrip`, `LivatarAgenda`, `LivatarYearCalendar`, `LivatarHeatmap`, `LivatarDatePicker`; `LivatarCalendar` is now sparse by default (`fill` floods every day).
- **Effects**: `LivatarGlobe` is a real dotted-continent globe; `LivatarOrbit` faces stay upright.
- **`LivatarBreadcrumbs`** takes `onNavigate`.
- **Components gallery**: every demo has a Character picker and a Shuffle button to re-skin it with any human-like style (memoji, clay, human, toon, anime, chibi, flat, notion, hero, kid, fantasy…). Components that default to the emoji ball start with a shuffled human style. `LivatarCalendar` now floods every day with its own seeded face (`fill`, `size`).
- **10 character styles** (76 characters): `fantasy`, `pirate`, `job`, `creature`, `spooky`, `kid`, `critter`, `mascot`, `scifi`, `myth`, each with a `kind` option.
- **28 React components** in `livatar/components`, modelled on shadcn, Magic UI, HeroUI, Ant Design and Aceternity patterns, each with a face that reacts to state:
  effects (`LivatarAnimatedTooltip`, `LivatarDock`, `LivatarTiltCard`, `LivatarSpotlightCard`, `LivatarCompare`, `LivatarFocusCards`, `LivatarExpandableCard`, `LivatarBento`, `LivatarPointer`, `LivatarOrbit`, `LivatarBeam`, `LivatarGlobe`),
  primitives (`LivatarAvatar`, `LivatarTabs`, `LivatarDialog`, `LivatarTooltip`, `LivatarPopover`, `LivatarSwitch`, `LivatarSlider`, `LivatarCommand`, `LivatarCalendar`, `LivatarPagination`, `LivatarAlert`),
  more effects (`LivatarBeamNetwork`, `LivatarBorderBeam`, `LivatarMeteors`, `LivatarPulse`, `LivatarParticles`, `LivatarAura`, `LivatarMarquee3D`, `LivatarSphereCloud`, `LivatarLens`, `LivatarProximityGrid`, `LivatarTracingBeam`, `LivatarParallax`),
  playful (`LivatarMagnetic`, `LivatarCursorTrail`, `LivatarFlipCard`, `LivatarCarousel3D`, `LivatarRain`, `LivatarMemory`, `LivatarSpinWheel`, `LivatarPeek`, `LivatarSwarm`, `LivatarSwipeCards`, `LivatarMoodPicker`, `LivatarSpeech`, `LivatarLeaderboard`, `LivatarSlotMachine`, `LivatarWave`, `LivatarBuddy`, `LivatarPhotoBooth`, `LivatarRipple`),
  Ant Design style (`LivatarTimeline`, `LivatarComment`, `LivatarResult`, `LivatarSegmented`, `LivatarStatistic`, `LivatarTour`).

## 0.3.0

### New
- **`LivatarInput` `follow` and `cycle`**: the face is seeded from the typed text (every username gets its own face), and clicking the face switches the character type.
- **Component variants**: the components gallery shows creative alternates (tabs) for progress, stepper, countdown, loader, empty state, upload, help launcher, avatar stack, profile card, testimonial, bell, reactions, theme toggle and more, plus live popup previews for toast and cookie consent, with phone layouts on small screens.
- **Avatar API, Figma plugin and scaffolding**: `npx livatar api` (local avatar API) with a Cloudflare Worker example, a Figma/FigJam plugin, `npx livatar components` and `npx livatar add <name>`.
- **New components**: `LivatarSkeleton` (10 kinds), `LivatarMarquee`, `LivatarConfetti`, `LivatarPresence` (presence, typing, multiplayer cursors).
- **Photo with fallback**: `LivatarPhoto` and vanilla `photoFallback()` show the user's photo or, when it is missing or broken, their seeded livatar in the same box.
- **9 new styles** (37 in all): `weather`, `sport`, `music`, `sea`, `bug`, `magic`, `party`, `season`, `tool`, 8 kinds each, every one with a mood-aware face and one extra option (sparkles, motion lines, floating notes, bubbles, a flower, confetti, falling leaves or snow, tool finish). Appended to the registry, so existing livatar codes are unchanged.
- **`livatar/roam`**: full-body animals that spawn and roam the page with species habits (koala naps, naughty pig, flying birds, scratching cat…), pat and pick-up, and optional synthesized sounds (off by default). The site has a 🐾 header button: off → pets → pets with sound.
- **Wordmark art**: `assets/wordmark.svg`, the word livatar as a mosaic of 857 faces with a sweeping light (README), and a mouse-magnifier mosaic in the site footer.
- **Virtual pet with legs**: `LivatarPet` (and the Life page) now live in a yard: the pet walks around on legs, turns the way it goes, eats, plays, sleeps, and shows hunger, tiredness and love. The footer wordmark has living faces too.
- Dice buttons on the site are now an animated livatar cube; smoother mobile loading screen.

### Package
- New export `livatar/roam`; ships `figma-plugin` and `examples`.

## 0.2.0

### New
- **`livatar/life`**: personality engine (7 presets or seeded traits), `feel()` text sentiment, context-aware reactions, AI assistant face (`assistant()` with streaming), virtual pet with persistence and levels, multiplayer rooms (`group()`: greetings, gaze at the speaker, chat moods).
- **`livatar/components`**: 40 ready-made React / Next.js components with living characters, including `LivatarCall` (meeting window with a speaker stage, raised hands and floating reactions), `LivatarChainLoader` (chain, orbit, conga, stack), checkout, inline inputs, OTP, search, pricing, poll, focus timer, growing to-do list, copy button and more.
- **11 new styles** (`ui`, `device`, `fruit`, `drink`, `vehicle`, `tech`, `money`, `home`, `office`, `dev`, `human`) and the **`ai` style** (gemini, claude, grok, chatgpt inspired characters).
- **540+ animated brand icons** (`livatar/icons`).
- Agent support: `SKILL.md`, `AGENTS.md`, `llms.txt`, `npx livatar skill`.

### Fixed
- An AI stream that fails now shows the error face instead of talking forever.
- Duplicate SVG ids when the same avatar appears twice on a page.

### Package
- Ships only `dist`, `bin`, `skills` and docs; tests guard the tarball contents and every export.
- `engines.node >= 18`.

## 0.1.0
- First release.
