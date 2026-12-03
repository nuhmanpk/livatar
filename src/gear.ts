/* ------------------------------------------------------------------ *
 *  Gear: options every style understands, drawn on top of the character.
 *
 *    options: { headwear: 'crown', eyewear: 'sun', effect: 'sparkles', status: 'online', accent: '#ff5d8f' }
 *
 *  Placement comes from the style's own eyes (data-lv-eye), so a hat sits
 *  on a fruit's head as well as on a memoji's. Gear never reads the seeded
 *  rand: adding it cannot change an existing avatar. Every list is
 *  append-only (codes store indexes).
 * ------------------------------------------------------------------ */
import { setGearHook } from './core'

const n = (v: number) => Math.round(v * 10) / 10

export { HEADWEAR, EYEWEAR, EFFECT, STATUS, ACCENT, GEAR_VARIANTS, type GearOptions, type Headwear, type Eyewear, type Effect, type Status } from './gear-lists'

const SAFE = /^(#[0-9a-f]{3,8}|[a-z]+|rgba?\([\d\s.,%]+\)|hsla?\([\d\s.,%deg]+\))$/i
const col = (v: unknown, d: string) => (typeof v === 'string' && SAFE.test(v) ? v : d)
const INK = '#1f1a2e'
const P = (d: string, fill: string, extra = '') => `<path d="${d}" fill="${fill}"${extra}/>`
const S = (d: string, c: string, w: number, extra = '') => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"${extra}/>`
const C = (x: number, y: number, r: number, fill: string, extra = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"${extra}/>`
const R = (x: number, y: number, w: number, h: number, fill: string, rx = 0, extra = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}"${rx ? ` rx="${rx}"` : ''} fill="${fill}"${extra}/>`
const star = (x: number, y: number, r: number, fill: string) => {
  let d = ''
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5
    const k = i % 2 ? r * 0.45 : r
    d += `${i ? 'L' : 'M'}${n(x + Math.cos(a) * k)} ${n(y + Math.sin(a) * k)}`
  }
  return P(d + 'Z', fill)
}
const heart = (x: number, y: number, r: number, fill: string) =>
  P(`M${x} ${n(y + r * 0.8)}C${n(x - r * 1.6)} ${n(y - r * 0.3)} ${n(x - r * 0.8)} ${n(y - r * 1.5)} ${x} ${n(y - r * 0.55)}C${n(x + r * 0.8)} ${n(y - r * 1.5)} ${n(x + r * 1.6)} ${n(y - r * 0.3)} ${x} ${n(y + r * 0.8)}Z`, fill)
const twinkle = (dur: number, begin: number) => `<animate attributeName="opacity" values="1;.25;1" dur="${dur}s" begin="${begin}s" repeatCount="indefinite"/>`
const bob = (dy: number, dur: number) => `<animateTransform attributeName="transform" type="translate" values="0 0;0 ${dy};0 0" dur="${dur}s" repeatCount="indefinite"/>`

/*
 * Local frame: (0,0) is the point between the eyes, eyes at x = ±10.5,
 * top of the head near y = -32, head half-width about 28.
 */
/** Highest point of each headwear in local units (for fitting it inside the frame). */
const HAT_TOP: Record<string, number> = { party: -65, crown: -54, beanie: -52, cap: -48, tophat: -62, wizard: -70, halo: -47, bow: -40, flower: -38, headphones: -36, santa: -56, cowboy: -50, tiara: -46, horns: -53, antenna: -54, chef: -64, graduation: -51, viking: -57, bunny: -66, cat: -47, propeller: -52, pirate: -50, bandana: -44 }

function hat(kind: string, a: string | undefined): string {
  switch (kind) {
    case 'party': {
      const c = a ?? '#ff5d8f'
      return P('M-12 -27L4 -60L16 -24Z', c) + S('M-8 -36L11 -33M-3 -46L13 -43', '#fff', 2.4, ' opacity=".8"') + C(4, -61, 4, '#ffc93c')
    }
    case 'crown': {
      const c = a ?? '#ffc93c'
      return P('M-20 -26L-23 -50L-11 -38L0 -54L11 -38L23 -50L20 -26Z', c, ` stroke="#d99a00" stroke-width="1.5" stroke-linejoin="round"`) + C(0, -33, 3, '#e8414f') + C(-12, -31, 2.2, '#3db9ff') + C(12, -31, 2.2, '#4cd28a')
    }
    case 'beanie': {
      const c = a ?? '#3db9ff'
      return P('M-29 -22C-29 -48 29 -48 29 -22Z', c) + R(-31, -26, 62, 9, c, 4, ' opacity=".85"') + S('M-24 -22H24', 'rgba(0,0,0,.12)', 3) + C(0, -46, 6, '#fff')
    }
    case 'cap': {
      const c = a ?? '#e8414f'
      return P('M-27 -22C-27 -48 27 -48 27 -22Z', c) + P('M10 -24C24 -26 38 -24 42 -19C32 -17 18 -18 6 -20Z', c, ' opacity=".8"') + C(0, -43, 2.4, 'rgba(0,0,0,.25)')
    }
    case 'tophat': {
      const c = a ?? INK
      return R(-17, -62, 34, 36, c, 3) + R(-17, -34, 34, 6, '#e8414f') + R(-28, -29, 56, 6, c, 3)
    }
    case 'wizard': {
      const c = a ?? '#6c63ff'
      return P('M-18 -28L6 -70L20 -27Z', c) + R(-30, -31, 60, 7, c, 3.5) + star(1, -45, 4.5, '#ffc93c') + star(10, -36, 2.6, '#ffc93c')
    }
    case 'halo':
      return `<g>${`<ellipse cx="0" cy="-42" rx="20" ry="5" fill="none" stroke="${a ?? '#ffd84d'}" stroke-width="3.5"/>`}${bob(-2, 2.4)}</g>`
    case 'bow': {
      const c = a ?? '#ff5d8f'
      return `<g transform="translate(14 -30) rotate(18)">${P('M0 0L-13 -8V8Z', c)}${P('M0 0L13 -8V8Z', c)}${C(0, 0, 3.6, c, ' stroke="rgba(0,0,0,.15)"')}</g>`
    }
    case 'flower': {
      const c = a ?? '#ff8ab3'
      let petals = ''
      for (let i = 0; i < 5; i++) {
        const t = (i * 2 * Math.PI) / 5
        petals += C(n(17 + Math.cos(t) * 5), n(-29 + Math.sin(t) * 5), 4.2, c)
      }
      return petals + C(17, -29, 3.4, '#ffc93c')
    }
    case 'headphones': {
      const c = a ?? INK
      return S('M-27 2C-30 -44 30 -44 27 2', c, 4.5) + R(-35, -8, 11, 18, c, 5) + R(24, -8, 11, 18, c, 5) + R(-33, -5, 5, 12, '#ff5d8f', 2.5) + R(28, -5, 5, 12, '#ff5d8f', 2.5)
    }
    case 'santa': {
      const c = a ?? '#e8414f'
      return P('M-26 -24C-24 -50 14 -58 30 -38L22 -24Z', c) + R(-29, -28, 56, 9, '#fff', 4.5) + C(31, -38, 5.5, '#fff')
    }
    case 'cowboy': {
      const c = a ?? '#a8673f'
      return P('M-38 -24C-30 -16 30 -16 38 -24C30 -30 -30 -30 -38 -24Z', c) + P('M-18 -27C-20 -50 -6 -44 0 -48C6 -44 20 -50 18 -27Z', c) + R(-18, -32, 36, 4, INK, 1, ' opacity=".55"')
    }
    case 'tiara': {
      const c = a ?? '#c0c6d0'
      return S('M-22 -27Q0 -36 22 -27', c, 3) + P('M-10 -30L-6 -40L-2 -31M2 -31L6 -42L10 -30', 'none', ` stroke="${c}" stroke-width="2.4" stroke-linejoin="round"`) + C(6, -43, 2.4, '#ff5d8f') + C(-6, -41, 1.8, '#3db9ff')
    }
    case 'horns': {
      const c = a ?? '#e8414f'
      return P('M-20 -24C-30 -34 -28 -46 -22 -52C-20 -42 -14 -36 -11 -29Z', c) + P('M20 -24C30 -34 28 -46 22 -52C20 -42 14 -36 11 -29Z', c)
    }
    case 'antenna': {
      const c = a ?? '#4cd28a'
      return S('M-8 -28L-14 -48M8 -28L14 -48', INK, 2) + `<g>${C(-14, -50, 4, c)}${C(14, -50, 4, c)}${bob(-2, 1.4)}</g>`
    }
    case 'chef': {
      const c = a ?? '#ffffff'
      return C(-12, -46, 10, c) + C(0, -52, 12, c) + C(12, -46, 10, c) + R(-19, -40, 38, 14, c, 2) + S('M-19 -32H19', 'rgba(0,0,0,.1)', 1.5)
    }
    case 'graduation': {
      const c = a ?? INK
      return P('M-20 -30C-20 -40 20 -40 20 -30Z', c) + P('M0 -50L34 -40L0 -30L-34 -40Z', c) + S('M24 -43V-26', '#ffc93c', 2) + C(24, -24, 2.6, '#ffc93c')
    }
    case 'viking': {
      const c = a ?? '#c0c6d0'
      return P('M-25 -22C-25 -50 25 -50 25 -22Z', c) + R(-27, -26, 54, 6, '#a8673f', 2) + P('M-24 -32C-36 -34 -40 -46 -36 -56C-32 -48 -26 -44 -20 -42Z', '#fff7e6') + P('M24 -32C36 -34 40 -46 36 -56C32 -48 26 -44 20 -42Z', '#fff7e6')
    }
    case 'bunny': {
      const c = a ?? '#ffffff'
      return `<ellipse cx="-11" cy="-48" rx="6" ry="17" fill="${c}" transform="rotate(-12 -11 -48)"/><ellipse cx="11" cy="-48" rx="6" ry="17" fill="${c}" transform="rotate(12 11 -48)"/>` +
        `<ellipse cx="-11" cy="-48" rx="3" ry="11" fill="#ffb3c8" transform="rotate(-12 -11 -48)"/><ellipse cx="11" cy="-48" rx="3" ry="11" fill="#ffb3c8" transform="rotate(12 11 -48)"/>`
    }
    case 'cat': {
      const c = a ?? INK
      return P('M-26 -22L-24 -46L-8 -32Z', c) + P('M26 -22L24 -46L8 -32Z', c) + P('M-22 -27L-21 -40L-13 -32Z', '#ffb3c8') + P('M22 -27L21 -40L13 -32Z', '#ffb3c8')
    }
    case 'propeller': {
      const c = a ?? '#3db9ff'
      return P('M-24 -24C-24 -46 24 -46 24 -24Z', c) + P('M-24 -24C-24 -46 0 -46 0 -24Z', '#ffc93c') + S('M0 -42V-48', INK, 2) +
        `<g><ellipse cx="0" cy="-49" rx="14" ry="2.6" fill="#e8414f"/><animateTransform attributeName="transform" type="scale" values="1 1;.2 1;1 1" dur=".5s" additive="sum" repeatCount="indefinite"/></g>`
    }
    case 'pirate': {
      const c = a ?? INK
      return P('M-34 -24C-26 -32 -16 -50 0 -50C16 -50 26 -32 34 -24C20 -28 -20 -28 -34 -24Z', c) + C(0, -36, 4, '#fff') + S('M-3 -39L3 -33M3 -39L-3 -33', c, 1.4)
    }
    case 'bandana': {
      const c = a ?? '#e8414f'
      return P('M-28 -18C-28 -44 28 -44 28 -18C14 -24 -14 -24 -28 -18Z', c) + P('M26 -20L36 -14L30 -26Z', c) + C(-10, -30, 1.6, '#fff') + C(6, -34, 1.6, '#fff') + C(14, -26, 1.6, '#fff')
    }
  }
  return ''
}

function glasses(kind: string, a: string | undefined): string {
  const L = -10.5
  const Rx = 10.5
  switch (kind) {
    case 'round': {
      const c = a ?? INK
      return C(L, 0, 7.5, 'rgba(255,255,255,.18)', ` stroke="${c}" stroke-width="2"`) + C(Rx, 0, 7.5, 'rgba(255,255,255,.18)', ` stroke="${c}" stroke-width="2"`) + S('M-3 -1Q0 -3 3 -1', c, 2)
    }
    case 'square': {
      const c = a ?? INK
      return R(-19, -6, 15, 12, 'rgba(255,255,255,.18)', 2.5, ` stroke="${c}" stroke-width="2.2"`) + R(4, -6, 15, 12, 'rgba(255,255,255,.18)', 2.5, ` stroke="${c}" stroke-width="2.2"`) + S('M-4 -1H4', c, 2.2)
    }
    case 'sun': {
      const c = a ?? INK
      return P('M-20 -6H-3C-2 4 -6 8 -12 8C-18 8 -21 3 -20 -6Z', c) + P('M20 -6H3C2 4 6 8 12 8C18 8 21 3 20 -6Z', c) + S('M-3 -4H3', c, 2) + S('M-16 -3L-13 0', '#fff', 1.4, ' opacity=".6"') + S('M7 -3L10 0', '#fff', 1.4, ' opacity=".6"')
    }
    case 'aviator': {
      const c = a ?? '#ffc93c'
      const lens = 'rgba(40,40,60,.75)'
      return P('M-20 -5C-20 -7 -4 -7 -3 -4C-3 4 -8 8 -12 8C-17 8 -20 3 -20 -5Z', lens, ` stroke="${c}" stroke-width="1.6"`) + P('M20 -5C20 -7 4 -7 3 -4C3 4 8 8 12 8C17 8 20 3 20 -5Z', lens, ` stroke="${c}" stroke-width="1.6"`) + S('M-3 -4Q0 -6 3 -4M-12 -7H12', c, 1.6)
    }
    case 'heart': {
      const c = a ?? '#ff4d6d'
      return heart(L, -1, 6, c) + heart(Rx, -1, 6, c) + S('M-4 -2H4', c, 2)
    }
    case 'star': {
      const c = a ?? '#ffc93c'
      return star(L, 0, 9, c) + star(Rx, 0, 9, c) + S('M-3 -1H3', c, 2)
    }
    case 'monocle': {
      const c = a ?? '#ffc93c'
      return C(Rx, 0, 7.5, 'rgba(255,255,255,.2)', ` stroke="${c}" stroke-width="2"`) + S('M17 4C20 12 16 20 18 28', c, 1)
    }
    case 'visor': {
      const c = a ?? '#3db9ff'
      return R(-22, -6, 44, 11, c, 5.5, ' opacity=".8"') + S('M-17 -2H-6', '#fff', 1.6, ' opacity=".7"')
    }
    case '3d':
      return R(-20, -6, 16, 11, '#e8414f', 2, ' opacity=".8"') + R(4, -6, 16, 11, '#3db9ff', 2, ' opacity=".8"') + S('M-21 -6H21M-4 -2H4', a ?? '#fff', 2)
    case 'goggles': {
      const c = a ?? '#ff8a3d'
      return S('M-28 -1H28', c, 4) + C(L, 0, 8, 'rgba(160,220,255,.45)', ` stroke="${c}" stroke-width="3"`) + C(Rx, 0, 8, 'rgba(160,220,255,.45)', ` stroke="${c}" stroke-width="3"`)
    }
    case 'mask': {
      const c = a ?? INK
      return P('M-24 -4C-20 -10 -6 -8 0 -4C6 -8 20 -10 24 -4C24 4 16 8 10 6C6 5 3 2 0 2C-3 2 -6 5 -10 6C-16 8 -24 4 -24 -4Z', c) +
        `<ellipse cx="-10" cy="-1" rx="4.4" ry="3" fill="#fff" opacity=".12"/><ellipse cx="10" cy="-1" rx="4.4" ry="3" fill="#fff" opacity=".12"/>`
    }
    case 'cateye': {
      const c = a ?? '#b56bff'
      return P('M-21 -8C-14 -6 -5 -6 -3 -3C-3 4 -8 7 -12 7C-18 7 -20 2 -21 -8Z', 'rgba(255,255,255,.15)', ` stroke="${c}" stroke-width="2.2" stroke-linejoin="round"`) + P('M21 -8C14 -6 5 -6 3 -3C3 4 8 7 12 7C18 7 20 2 21 -8Z', 'rgba(255,255,255,.15)', ` stroke="${c}" stroke-width="2.2" stroke-linejoin="round"`) + S('M-3 -2H3', c, 2)
    }
    case 'pixel': {
      const c = a ?? INK
      return R(-21, -5, 18, 4, c) + R(-19, -1, 14, 4, c) + R(3, -5, 18, 4, c) + R(5, -1, 14, 4, c) + R(-3, -5, 6, 3, c) + R(-17, -4, 3, 2, '#fff') + R(7, -4, 3, 2, '#fff')
    }
  }
  return ''
}

function effect(kind: string, a: string | undefined): string {
  switch (kind) {
    case 'sparkles': {
      const c = a ?? '#ffd84d'
      const sp = (x: number, y: number, r: number, b: number) =>
        `<g>${P(`M${x} ${y - r}Q${x} ${y} ${x + r} ${y}Q${x} ${y} ${x} ${y + r}Q${x} ${y} ${x - r} ${y}Q${x} ${y} ${x} ${y - r}Z`, c)}${twinkle(1.6, b)}</g>`
      return sp(-30, -26, 5, 0) + sp(32, -14, 4, 0.5) + sp(28, 22, 3.5, 1)
    }
    case 'hearts': {
      const c = a ?? '#ff4d6d'
      return `<g>${heart(-30, -22, 4, c)}${bob(-3, 2)}</g><g>${heart(31, -28, 3.2, c)}${bob(-3, 2.6)}</g><g>${heart(33, 10, 2.6, c)}${bob(-2, 1.8)}</g>`
    }
    case 'stars': {
      const c = a ?? '#ffc93c'
      return `<g>${star(-30, -24, 4.5, c)}${twinkle(1.8, 0)}</g><g>${star(31, -22, 3.5, c)}${twinkle(1.8, 0.6)}</g><g>${star(30, 16, 3, c)}${twinkle(1.8, 1.2)}</g>`
    }
    case 'zzz': {
      const c = a ?? '#6c63ff'
      const z = (x: number, y: number, s: number) => S(`M${x} ${y}H${x + s}L${x} ${y + s}H${x + s}`, c, 1.8)
      return `<g>${z(20, -24, 6)}${z(28, -34, 4.5)}${z(34, -42, 3.4)}${bob(-2, 2.4)}</g>`
    }
    case 'notes': {
      const c = a ?? '#6c63ff'
      const note = (x: number, y: number) => `<ellipse cx="${x}" cy="${y}" rx="3" ry="2.3" fill="${c}"/>${S(`M${x + 2.6} ${y}V${y - 10}L${x + 7} ${y - 8}`, c, 1.6)}`
      return `<g>${note(-32, -14)}${bob(-3, 2.2)}</g><g>${note(26, -26)}${bob(-3, 1.7)}</g>`
    }
    case 'confetti': {
      const cs = a ? [a, a, a, a, a, a] : ['#ff5d8f', '#ffc93c', '#3db9ff', '#4cd28a', '#b56bff', '#ff8a3d']
      const pts: [number, number, number][] = [[-32, -30, 20], [-24, -42, -30], [26, -40, 45], [34, -24, -10], [-34, 4, 60], [33, 8, -40]]
      return pts.map(([x, y, r], i) => R(x, y, 4, 2.2, cs[i], 0.6, ` transform="rotate(${r} ${x} ${y})"`)).join('')
    }
    case 'snow': {
      const c = a ?? '#ffffff'
      const pts: [number, number, number][] = [[-30, -34, 2], [-18, -46, 1.5], [24, -42, 2.2], [34, -20, 1.6], [-36, -6, 1.6], [36, 8, 2]]
      return `<g>${pts.map(([x, y, r]) => C(x, y, r, c, ' stroke="#c9dcff" stroke-width=".6"')).join('')}${bob(3, 3)}</g>`
    }
    case 'bubbles': {
      const c = a ?? '#9ee2ff'
      const b = (x: number, y: number, r: number) => C(x, y, r, 'rgba(255,255,255,.25)', ` stroke="${c}" stroke-width="1.2"`) + C(x - r * 0.35, y - r * 0.35, r * 0.25, '#fff')
      return `<g>${b(-31, -18, 4)}${b(-26, -32, 2.6)}${b(30, -26, 3.4)}${bob(-3, 2.6)}</g>`
    }
    case 'blush': {
      const c = a ?? '#ff7a93'
      return `<ellipse cx="-16" cy="9" rx="5" ry="3" fill="${c}" opacity=".45"/><ellipse cx="16" cy="9" rx="5" ry="3" fill="${c}" opacity=".45"/>`
    }
    case 'freckles': {
      const c = a ?? '#a8673f'
      return [[-18, 7], [-14, 9], [-17, 11], [18, 7], [14, 9], [17, 11]].map(([x, y]) => C(x, y, 0.9, c, ' opacity=".7"')).join('')
    }
    case 'bandaid': {
      const c = a ?? '#f5c89a'
      return `<g transform="rotate(-25 17 9)">${R(9, 6.5, 16, 5.5, c, 2.7)}${R(14.5, 6.5, 5, 5.5, 'rgba(0,0,0,.12)')}</g>`
    }
    case 'moustache': {
      const c = a ?? '#4a3328'
      return P('M0 13C-4 10 -10 10 -14 14C-10 14 -6 17 0 15C6 17 10 14 14 14C10 10 4 10 0 13Z', c)
    }
    case 'glow': {
      const c = a ?? '#ffd84d'
      return `<g opacity=".5">${C(0, -2, 36, 'none', ` stroke="${c}" stroke-width="3" stroke-dasharray="2 5"`)}<animateTransform attributeName="transform" type="rotate" values="0;360" dur="12s" repeatCount="indefinite"/></g>`
    }
    case 'rainbow': {
      const cs = ['#e8414f', '#ff8a3d', '#ffc93c', '#4cd28a', '#3db9ff', '#6c63ff']
      return `<g opacity=".85">${cs.map((c, i) => S(`M${-40 + i * 2.4} -16A${40 - i * 2.4} ${40 - i * 2.4} 0 0 1 ${40 - i * 2.4} -16`, c, 2.4)).join('')}</g>`
    }
    case 'fire': {
      const c = a ?? '#ff8a3d'
      const f = (x: number, y: number, s: number, d: number) =>
        `<g>${P(`M${x} ${y}C${x - 5 * s} ${y - 3 * s} ${x - 3 * s} ${y - 9 * s} ${x} ${y - 13 * s}C${x + 1 * s} ${y - 8 * s} ${x + 5 * s} ${y - 6 * s} ${x} ${y}Z`, c)}${P(`M${x} ${y}C${x - 2.4 * s} ${y - 2 * s} ${x - 1.4 * s} ${y - 5 * s} ${x} ${y - 7 * s}C${x + 1.6 * s} ${y - 4 * s} ${x + 2.4 * s} ${y - 2 * s} ${x} ${y}Z`, '#ffd84d')}${twinkle(0.6, d)}</g>`
      return f(-14, -30, 1, 0) + f(0, -34, 1.3, 0.2) + f(14, -30, 1, 0.4)
    }
  }
  return ''
}

/** Corner badge, drawn in frame units (outside the character, never clipped). */
export function statusBadge(kind: unknown, accent?: unknown): string {
  if (typeof kind !== 'string' || kind === 'none') return ''
  const ring = (fill: string, inner = '') => `<g data-lv-status="${kind}">${C(84, 84, 10, '#fff')}${C(84, 84, 7.5, fill)}${inner}</g>`
  switch (kind) {
    case 'online': return ring(col(accent, '#2fc26b'))
    case 'away': return ring(col(accent, '#ffb020'), P('M84 79.5V84.5L87.5 86.5', 'none', ' stroke="#fff" stroke-width="1.8" stroke-linecap="round"'))
    case 'busy': return ring(col(accent, '#e8414f'), R(79.5, 83, 9, 2.2, '#fff', 1))
    case 'offline': return ring('#fff', C(84, 84, 5, 'none', ` stroke="${col(accent, '#9aa0ab')}" stroke-width="2.2"`))
    case 'verified': return ring(col(accent, '#3d8bff'), S('M80.5 84L83 86.5L87.5 81.5', '#fff', 2))
    case 'star': return ring(col(accent, '#ffb020'), star(84, 84.4, 5, '#fff'))
    case 'live': return `<g data-lv-status="live">${R(66, 78, 30, 13, '#fff', 6.5)}${R(67.5, 79.5, 27, 10, col(accent, '#e8414f'), 5)}<text x="81" y="87.2" font-family="system-ui,sans-serif" font-size="7" font-weight="800" fill="#fff" text-anchor="middle">LIVE</text></g>`
    case 'new': return `<g data-lv-status="new">${R(66, 78, 30, 13, '#fff', 6.5)}${R(67.5, 79.5, 27, 10, col(accent, '#6c63ff'), 5)}<text x="81" y="87.2" font-family="system-ui,sans-serif" font-size="7" font-weight="800" fill="#fff" text-anchor="middle">NEW</text></g>`
  }
  return ''
}

/** Centre and spacing of the style's eyes, read from its data-lv-eye groups. */
export function eyeAnchor(inner: string): { x: number; y: number; u: number } {
  // each eye's balanced <g data-lv-eye>…</g> group
  const parts: string[] = []
  for (let at = inner.indexOf('data-lv-eye='); at >= 0 && parts.length < 2; at = inner.indexOf('data-lv-eye=', at + 1)) {
    const start = inner.lastIndexOf('<', at)
    let depth = 0
    let end = start
    for (const m of inner.slice(start).matchAll(/<(\/?)g[\s>]|\/>/g)) {
      if (m[0] === '/>') continue
      depth += m[1] ? -1 : 1
      if (depth === 0) { end = start + (m.index ?? 0); break }
    }
    parts.push(inner.slice(start, end))
    at = end
  }
  const centres: [number, number][] = []
  let width = 0
  for (const p of parts.slice(0, 2)) {
    const xs: number[] = []
    const ys: number[] = []
    for (const m of p.matchAll(/\bc?x="(-?[\d.]+)"\s+c?y="(-?[\d.]+)"(?:\s+(?:width|r|rx)="([\d.]+)")?(?:\s+(?:height|ry)="([\d.]+)")?/g)) {
      const x = +m[1]
      const y = +m[2]
      const isRect = m[0][0] === 'x'
      const w = m[3] ? +m[3] : 0
      const h = m[4] ? +m[4] : w
      if (isRect) { xs.push(x, x + w); ys.push(y, y + h) } else { xs.push(x - w, x + w); ys.push(y - h, y + h) }
    }
    if (!xs.length) for (const m of p.matchAll(/\sd="M(-?[\d.]+)[ ,](-?[\d.]+)([^"a-z]*)/g)) {
      xs.push(+m[1]); ys.push(+m[2])
      for (const q of m[3].matchAll(/(-?[\d.]+)[ ,](-?[\d.]+)/g)) { xs.push(+q[1]); ys.push(+q[2]) }
    }
    if (xs.length) width = Math.max(width, Math.max(...xs) - Math.min(...xs))
    if (xs.length) centres.push([(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2])
  }
  if (centres.length < 2) {
    const c = centres[0] ?? [50, 46]
    return { x: c[0], y: c[1], u: width > 14 ? Math.max(0.55, Math.min(1.35, width / 28)) : 0.95 }
  }
  const [[x1, y1], [x2, y2]] = centres
  const d = Math.abs(x2 - x1)
  return { x: (x1 + x2) / 2, y: (y1 + y2) / 2, u: Math.max(0.55, Math.min(1.35, d / 21)) }
}

/** Gear markup for a rendered character: `back` goes behind it, `front` on top. */
export function gear(inner: string, o: Record<string, unknown>, fit?: { scale?: number; dy?: number }): string {
  const hw = typeof o.headwear === 'string' ? o.headwear : 'none'
  const ew = typeof o.eyewear === 'string' ? o.eyewear : 'none'
  const ef = typeof o.effect === 'string' ? o.effect : 'none'
  if (hw === 'none' && ew === 'none' && ef === 'none') return inner
  const a = typeof o.accent === 'string' && SAFE.test(o.accent) ? o.accent : undefined
  const at = eyeAnchor(inner)
  const x = at.x
  const y = at.y + (fit?.dy ?? 0)
  const u = at.u * (fit?.scale ?? 1)
  const back = ef === 'glow' || ef === 'rainbow' ? effect(ef, a) : ''
  // shrink tall headwear about its brim (local y -27) so its top stays inside the frame (~4 units margin)
  const top = HAT_TOP[hw] ?? -50
  const brim = y + -27 * u
  const k = Math.round(Math.max(0.5, Math.min(1, (brim - 4) / ((-27 - top) * u))) * 100) / 100
  // still too tall (eyes near the top of the frame): slide it down the rest of the way
  const reach = y + (-27 + (top + 27) * k) * u
  const down = reach < 4 ? Math.round(((4 - reach) / u) * 10) / 10 : 0
  const hatSvg = hat(hw, a)
  const hatG = hatSvg && (k < 1 || down) ? `<g transform="translate(0 ${n(-27 + down)}) scale(${k}) translate(0 27)">${hatSvg}</g>` : hatSvg
  const front = (back ? '' : effect(ef, a)) + glasses(ew, a) + hatG
  const t = `translate(${n(x)} ${n(y)}) scale(${Math.round(u * 100) / 100})`
  const backG = back && `<g data-lv-gear="back" transform="${t}">${back}</g>`
  const frontG = front && `<g data-lv-gear="" transform="${t}">${front}</g>`
  // put front gear inside the head's moving group so it follows gaze, tilt and breathing
  const at2 = headSlot(inner)
  return backG + (at2 < 0 ? inner + frontG : inner.slice(0, at2) + frontG + inner.slice(at2))
}

/**
 * Index of the closing </g> of the innermost group around the first eye that
 * alive() moves (data-lv-depth / tilt / body) and that is not clipped, or -1.
 */
export function headSlot(inner: string): number {
  const eye = inner.indexOf('data-lv-eye=')
  if (eye < 0) return -1
  const stack: { start: number; tag: string }[] = []
  for (const m of inner.slice(0, eye).matchAll(/<(\/?)g(\s[^>]*)?>/g)) {
    if (m[1]) stack.pop()
    else stack.push({ start: m.index ?? 0, tag: m[0] })
  }
  stack.pop() // the eye group itself
  const moves = (t: string) => /data-lv-(?:depth|tilt|body)=/.test(t)
  const clipped = (t: string) => /clip-path=|mask=/.test(t)
  let pick = -1
  for (let i = stack.length - 1; i >= 0 && pick < 0; i--) if (moves(stack[i].tag) && !clipped(stack[i].tag)) pick = i
  if (pick < 0) return -1
  let depth = 0
  for (const m of inner.slice(stack[pick].start).matchAll(/<(\/?)g[\s>]/g)) {
    depth += m[1] ? -1 : 1
    if (depth === 0) return stack[pick].start + (m.index ?? 0)
  }
  return -1
}

/**
 * Turn on gear for every style. Importing `styles` (or `livatar/react`'s
 * code components) does this for you; call it once when you import single
 * styles such as `buddy` and want headwear, eyewear, effect or status.
 */
export function useGear(): void {
  setGearHook({ draw: gear, badge: statusBadge })
}
