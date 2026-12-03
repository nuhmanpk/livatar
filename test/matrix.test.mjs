// Render matrix: every style × every variant value × every mood must produce
// clean SVG. Catches NaN/undefined leaks, broken tags, duplicate ids and
// shapes drawn far outside the 100×100 frame.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createAvatar, styles, MOODS, useGear, variantsOf } from '../dist/index.js'
useGear()

/** Returns an error string, or null when tags are balanced. */
function checkTags(svg) {
  const stack = []
  for (const [, close, name, self] of svg.matchAll(/<(\/?)([a-zA-Z][\w:-]*)(?:"[^"]*"|[^>"])*?(\/?)>/g)) {
    if (self) continue
    if (!close) { stack.push(name); continue }
    const top = stack.pop()
    if (top !== name) return `</${name}> closes <${top}>`
  }
  return stack.length ? `unclosed <${stack.join('><')}>` : null
}

/** Numeric x/y-ish attributes far outside the frame mean a math bug. */
const COORD = /\s(?:cx|cy|x|y|x1|x2|y1|y2)="(-?[\d.]+)"/g
const LIMIT = 400

function combos(style) {
  const v = variantsOf(style)
  const keys = Object.keys(v).filter((k) => Array.isArray(v[k]) && v[k].length)
  const out = [{}]
  // vary one option at a time (full cartesian product would explode)
  for (const k of keys) for (const val of v[k]) if (val !== 'random') out.push({ [k]: val })
  return out
}

for (const style of Object.values(styles)) {
  test(`matrix: ${style.name}`, () => {
    let n = 0
    for (const options of combos(style))
      for (const mood of MOODS) {
        const svg = createAvatar(style, { seed: `m-${n}`, mood, options })
        const where = `${style.name} ${JSON.stringify(options)} ${mood}`
        n++
        assert.ok(svg.startsWith('<svg') && svg.endsWith('</svg>'), `${where}: not an svg`)
        assert.doesNotMatch(svg, /NaN|undefined|Infinity|\[object/, `${where}: bad value leaked`)
        const tagErr = checkTags(svg)
        assert.equal(tagErr, null, `${where}: ${tagErr}`)
        const ids = [...svg.matchAll(/\sid="([^"]+)"/g)].map((x) => x[1])
        assert.equal(new Set(ids).size, ids.length, `${where}: duplicate id`)
        for (const [, num] of svg.matchAll(COORD))
          assert.ok(Math.abs(+num) <= LIMIT, `${where}: coordinate ${num} far outside frame`)
      }
    assert.ok(n >= MOODS.length)
  })
}

test('gear never changes the character underneath', async () => {
  const { encode, decode } = await import('../dist/index.js')
  for (const style of Object.values(styles)) {
    const norm = (x) => x.replace(/lv[0-9a-z]+-/g, 'lvID-')
    const base = norm(createAvatar(style, { seed: 'g' }))
    const geared = norm(createAvatar(style, { seed: 'g', options: { headwear: 'crown', eyewear: 'round', effect: 'sparkles', status: 'online' } }))
    assert.ok(geared.includes('data-lv-gear'), `${style.name}: gear not drawn`)
    assert.ok(geared.includes('data-lv-status="online"'), `${style.name}: status not drawn`)
    // the style's own markup is still there, untouched
    const inner = base.slice(base.indexOf('</defs>'), base.lastIndexOf('</svg>'))
    const core = inner.replace(/^<\/defs><g clip-path="[^"]+">(<rect[^>]*\/>)?/, '').replace(/<\/g>$/, '')
    assert.ok(geared.includes(core.slice(0, 200)), `${style.name}: base drawing changed`)
    const cfg = { style: style.name, seed: 'g', options: { headwear: 'wizard', eyewear: 'sun', effect: 'stars', status: 'busy', accent: '#6c63ff' } }
    assert.deepEqual(decode(encode(cfg)).options, cfg.options, `${style.name}: gear options lost in code`)
  }
})
