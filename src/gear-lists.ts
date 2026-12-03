/* Gear option lists, kept free of imports so core can widen every style's
 * pickers without pulling in the gear drawings. All lists are append-only. */
export const HEADWEAR = ['none', 'party', 'crown', 'beanie', 'cap', 'tophat', 'wizard', 'halo', 'bow', 'flower', 'headphones', 'santa', 'cowboy', 'tiara', 'horns', 'antenna', 'chef', 'graduation', 'viking', 'bunny', 'cat', 'propeller', 'pirate', 'bandana'] as const
export const EYEWEAR = ['none', 'round', 'square', 'sun', 'aviator', 'heart', 'star', 'monocle', 'visor', '3d', 'goggles', 'mask', 'cateye', 'pixel'] as const
export const EFFECT = ['none', 'sparkles', 'hearts', 'stars', 'zzz', 'notes', 'confetti', 'snow', 'bubbles', 'blush', 'freckles', 'bandaid', 'moustache', 'glow', 'rainbow', 'fire'] as const
export const STATUS = ['none', 'online', 'away', 'busy', 'offline', 'verified', 'star', 'live', 'new'] as const
export const ACCENT = ['#ff5d8f', '#ff8a3d', '#ffc93c', '#4cd28a', '#3db9ff', '#6c63ff', '#b56bff', '#1f1a2e', '#ffffff', '#e8414f', '#00b3a4', '#c0c6d0'] as const

export type Headwear = (typeof HEADWEAR)[number]
export type Eyewear = (typeof EYEWEAR)[number]
export type Effect = (typeof EFFECT)[number]
export type Status = (typeof STATUS)[number]

export interface GearOptions {
  /** Hat or headpiece. */
  headwear?: Headwear
  /** Glasses or mask over the eyes. */
  eyewear?: Eyewear
  /** Floating or face effect. */
  effect?: Effect
  /** Corner badge: presence dot or marker. */
  status?: Status
  /** Main color for gear; each piece has its own default. */
  accent?: string
}

/** Variant lists for pickers and codes. */
export const GEAR_VARIANTS = { headwear: HEADWEAR, eyewear: EYEWEAR, effect: EFFECT, status: STATUS, accent: ACCENT }


/* Extra explicit-only colors. Styles still pick from their own lists at
 * random, so seeded avatars never change; these only widen the pickers. */
const MORE: Record<string, string[]> = {
  skin: ['#fde7d6', '#f9d4b4', '#eebd94', '#d9a066', '#b5774c', '#8d5524', '#5c3a21', '#3b2416', '#ffd6e0', '#c8f0d0', '#cfe0ff', '#e5d4ff'],
  hairColor: ['#0f0d0c', '#2b1d14', '#5a3825', '#8b5a2b', '#c68642', '#e6be8a', '#f5e1a4', '#b03a2e', '#e86a92', '#7d5ba6', '#3d8bff', '#2ec4b6', '#9aa0ab', '#f4f4f4'],
  fur: ['#2b2b2b', '#6b4f3a', '#d9b38c', '#f2e5d0', '#ff9f68', '#b8c4d6', '#c6a6ff', '#9be3c4'],
  eyeColor: ['#3b2a1e', '#6b4423', '#2f6f4f', '#3b6fa8', '#7a8a99', '#8a3ffc', '#c43c3c', '#d4a017'],
}
const CLOTH = ['#1f1a2e', '#ffffff', '#e8414f', '#ff8a3d', '#ffc93c', '#4cd28a', '#00b3a4', '#3db9ff', '#3d5afe', '#6c63ff', '#b56bff', '#ff5d8f', '#8b5a2b', '#9aa0ab', '#2e7d32', '#0d47a1']

const memo = new WeakMap<object, Record<string, readonly unknown[]>>()

/**
 * Every choice a style offers, for pickers and codes: its own `variants`,
 * extra explicit-only colors, and the shared gear options (headwear,
 * eyewear, effect, status, accent). Use this instead of `style.variants`.
 */
export function variantsOf(style: { variants?: { [k: string]: readonly unknown[] | undefined } }): Record<string, readonly unknown[]> {
  const hit = memo.get(style)
  if (hit) return hit
  const v = { ...(style.variants ?? {}) } as Record<string, readonly unknown[]>
  for (const [k, list] of Object.entries(v)) {
    if (!list.length || !list.every((x) => typeof x === 'string' && x[0] === '#')) continue
    const more = MORE[k] ?? CLOTH
    const seen = new Set(list.map((x) => (x as string).toLowerCase()))
    v[k] = [...list, ...more.filter((c) => !seen.has(c.toLowerCase()))]
  }
  for (const [k, list] of Object.entries(GEAR_VARIANTS)) if (!(k in v)) v[k] = list
  memo.set(style, v)
  return v
}

