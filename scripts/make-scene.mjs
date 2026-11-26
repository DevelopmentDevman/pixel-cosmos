// Generates hooks/scene.ts: a pixel-art solar system backdrop.
// Every shape is a run of whole pixels on a 320x180 grid, drawn with crispEdges.
// The Sun sits in the top-left corner; each planet rests on its own dotted orbit,
// placed around the edges so the middle of the screen stays quiet for the chat.
// Earth's continents come from Natural Earth 110m land (public domain), data/ne_110m_land.geojson.
// Run: node scripts/make-scene.mjs
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const W = 320
const H = 180
const here = dirname(fileURLToPath(import.meta.url))

// Seeded random so the scene is the same every build.
let seed = 1337
const rand = () => {
  seed = (seed * 1664525 + 1013904223) >>> 0
  return seed / 4294967296
}

// 4x4 Bayer matrix for ordered dithering.
const BAYER = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
].map(r => r.map(v => (v + 0.5) / 16))
const bayer = (x, y) => BAYER[((y % 4) + 4) % 4][((x % 4) + 4) % 4]

// Palette registry: each class name maps to one fill, written into the CSS.
const PAL = {}
function ramp(prefix, colors) {
  return colors.map((c, i) => {
    PAL[prefix + i] = c
    return prefix + i
  })
}

// A grid of class names, merged into horizontal runs when written.
const makeGrid = () => Array.from({ length: H }, () => new Array(W).fill(null))
function runs(grid) {
  const out = {}
  for (let y = 0; y < H; y++) {
    let x = 0
    while (x < W) {
      const c = grid[y][x]
      if (c === null) {
        x++
        continue
      }
      let x2 = x + 1
      while (x2 < W && grid[y][x2] === c) x2++
      ;(out[c] ??= []).push(`M${x} ${y}h${x2 - x}v1h-${x2 - x}z`)
      x = x2
    }
  }
  return Object.entries(out)
    .map(([c, d]) => `<path class="${c}" d="${d.join('')}"/>`)
    .join('')
}
const put = (grid, x, y, c) => {
  if (x >= 0 && x < W && y >= 0 && y < H) grid[y][x] = c
}

// Pick a ramp step from a 0..1 value, dithering between neighbours.
function shade(t, th, r) {
  const v = Math.max(0, Math.min(0.999, t)) * (r.length - 1)
  const i = Math.floor(v) + (v % 1 > th ? 1 : 0)
  return r[Math.min(i, r.length - 1)]
}

// ---------------------------------------------------------------- layout
const SUN = { x: -10, y: -10, r: 44 }
// R: orbit radius from the Sun; a: angle in degrees, 0 is right, 90 is straight down.
const BODIES = [
  { name: 'mercury', R: 62, a: 40, r: 3 },
  { name: 'venus', R: 82, a: 14, r: 5 },
  { name: 'earth', R: 128, a: 50, r: 16 },
  { name: 'mars', R: 145, a: 13, r: 6 },
  { name: 'jupiter', R: 205, a: 9, r: 17 },
  { name: 'saturn', R: 265, a: 11, r: 11 },
  { name: 'uranus', R: 318, a: 22, r: 8 },
  { name: 'neptune', R: 358, a: 29, r: 8 },
]
for (const b of BODIES) {
  const t = (b.a * Math.PI) / 180
  b.x = Math.round(SUN.x + Math.cos(t) * b.R)
  b.y = Math.round(SUN.y + Math.sin(t) * b.R)
  // Light comes from the Sun, mostly in the picture plane.
  const vx = SUN.x - b.x
  const vy = SUN.y - b.y
  const n = Math.hypot(vx, vy)
  b.L = { x: (vx / n) * 0.78, y: (vy / n) * 0.78, z: 0.62 }
}
const body = name => BODIES.find(b => b.name === name)

// Draw a lit sphere: colorAt gets the surface normal, the light amount and a dither threshold.
function sphere(grid, b, colorAt) {
  for (let y = Math.floor(b.y - b.r); y <= b.y + b.r; y++) {
    for (let x = Math.floor(b.x - b.r); x <= b.x + b.r; x++) {
      const dx = x + 0.5 - b.x
      const dy = y + 0.5 - b.y
      const d = Math.hypot(dx, dy)
      if (d >= b.r) continue
      const nx = dx / b.r
      const ny = dy / b.r
      const nz = Math.sqrt(1 - nx * nx - ny * ny)
      const light = nx * b.L.x + ny * b.L.y + nz * b.L.z
      put(grid, x, y, colorAt({ nx, ny, nz, light, th: bayer(x, y), d }))
    }
  }
}
// Light to a 0..1 ramp position, with a soft terminator.
const lit = light => (light + 0.12) / 1.0

// ---------------------------------------------------------------- sky
const SKY_COLORS = ['#060410', '#08061a', '#0a0720', '#0c0926', '#0f0b2c', '#120d32', '#150f38', '#18113e']
const skyBands = SKY_COLORS.map((c, i) => {
  const y = Math.round((i * H) / SKY_COLORS.length)
  const h = Math.round(((i + 1) * H) / SKY_COLORS.length) - y
  return `<path fill="${c}" d="M0 ${y}h${W}v${h}h-${W}z"/>`
}).join('')

// Nebula: soft noise blobs on a chunky 2x2 grid, kept low and away from the planets.
ramp('n', ['#1d1246', '#2a1758'])
const blobs = [
  { x: 165, y: 120, r: 48 },
  { x: 215, y: 150, r: 34 },
]
const neb = makeGrid()
for (let y = 0; y < H; y += 2) {
  for (let x = 0; x < W; x += 2) {
    let v = 0
    for (const b of blobs) {
      const d = Math.hypot((x - b.x) / 1.4, y - b.y) / b.r
      v += Math.max(0, 1 - d) ** 2
    }
    v += Math.sin(x * 0.09 + y * 0.05) * 0.06
    const th = BAYER[(y / 2) % 4][(x / 2) % 4]
    const c = v > 0.6 + th * 0.15 ? 'n1' : v > 0.32 + th * 0.18 ? 'n0' : null
    if (c) for (const [ox, oy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) put(neb, x + ox, y + oy, c)
  }
}

// ---------------------------------------------------------------- the Sun
const SUNR = ramp('su', ['#e0581a', '#f08a24', '#ffb53a', '#ffdc6a', '#fff4c4'])
const CORONA = ramp('co', ['#ff8a2a', '#ffc04a'])
const sun = makeGrid()
const corona = makeGrid()
for (let y = 0; y < SUN.y + SUN.r + 12; y++) {
  for (let x = 0; x < SUN.x + SUN.r + 12; x++) {
    const d = Math.hypot(x + 0.5 - SUN.x, y + 0.5 - SUN.y)
    const th = bayer(x, y)
    if (d < SUN.r) {
      const grain = Math.sin(x * 1.3 + y * 0.7) * Math.sin(y * 1.1 - x * 0.4) * 0.08
      put(sun, x, y, shade(1 - d / SUN.r + 0.18 + grain, th, SUNR))
    } else if (d < SUN.r + 10) {
      const t = (d - SUN.r) / 10
      if (t < 0.35 || 1 - t > th * 1.4) put(corona, x, y, t < 0.45 ? CORONA[1] : CORONA[0])
    }
  }
}

// ---------------------------------------------------------------- orbits
PAL.orb = '#4a4698'
const orbits = makeGrid()
for (const b of BODIES) {
  const step = 5 / b.R
  for (let t = 0; t < Math.PI / 2 + 0.2; t += step) {
    const x = Math.round(SUN.x + Math.cos(t) * b.R)
    const y = Math.round(SUN.y + Math.sin(t) * b.R)
    if (BODIES.some(o => Math.hypot(x - o.x, y - o.y) < o.r + (o.name === 'saturn' ? 24 : 4))) continue
    put(orbits, x, y, 'orb')
  }
}

// ---------------------------------------------------------------- planets
const planets = makeGrid()

const MERC = ramp('me', ['#1e1e24', '#4a4a54', '#86868f', '#bdbdc6'])
sphere(planets, body('mercury'), s => {
  const crater = Math.sin(s.nx * 9) * Math.sin(s.ny * 8) > 0.55
  return shade(lit(s.light) - (crater ? 0.25 : 0), s.th, MERC)
})

const VENUS = ramp('ve', ['#3a2a12', '#8a6a3a', '#d4b274', '#f4e2b0'])
sphere(planets, body('venus'), s => {
  const swirl = Math.sin(s.ny * 7 + s.nx * 3) * 0.08
  return shade(lit(s.light) + swirl, s.th, VENUS)
})

const MARS = ramp('ma', ['#2a0e08', '#6a2414', '#b0482a', '#e07a4a'])
const MARSCAP = ramp('mc', ['#5a4a4a', '#e8e0e0'])
sphere(planets, body('mars'), s => {
  if (s.ny < -0.78) return s.light > 0.1 ? MARSCAP[1] : MARSCAP[0]
  const dark = Math.sin(s.nx * 6 + 1) * Math.sin(s.ny * 5) > 0.3 ? 0.2 : 0
  return shade(lit(s.light) - dark, s.th, MARS)
})

const JZONE = ramp('jz', ['#3a2a1a', '#a8885a', '#e0c89a', '#f6ead0'])
const JBELT = ramp('jb', ['#2a160c', '#7a4a2a', '#b07a4a', '#d8a878'])
const JSPOT = ramp('js', ['#3a120a', '#8a2a1a', '#c8502a', '#e8805a'])
sphere(planets, body('jupiter'), s => {
  const spot = ((s.nx - 0.25) / 0.26) ** 2 + ((s.ny - 0.32) / 0.12) ** 2 < 1
  const zone = Math.sin(s.ny * 11 + Math.sin(s.nx * 7) * 0.35) > 0
  return shade(lit(s.light), s.th, spot ? JSPOT : zone ? JZONE : JBELT)
})

// Saturn with its rings, tipped toward us. The far half of the ring sits behind the ball.
const SAT = ramp('sa', ['#3a2c14', '#8a7040', '#d0b070', '#f0dca0'])
const RING = ramp('ri', ['#4a4232', '#9a8a64', '#d8c8a0'])
const ringFront = makeGrid()
{
  const S = body('saturn')
  const tilt = 0.3
  const slope = 0.2
  for (let y = S.y - 30; y <= S.y + 30; y++) {
    for (let x = S.x - 30; x <= S.x + 30; x++) {
      const dx = x + 0.5 - S.x
      const dyr = y + 0.5 - S.y + dx * slope
      const d = Math.hypot(dx, dyr / tilt)
      if (d < S.r * 1.3 || d > S.r * 2.1) continue
      if (d > S.r * 1.68 && d < S.r * 1.78) continue // the Cassini gap
      const shadowed = dyr < 0 && Math.hypot(dx, y + 0.5 - S.y) < S.r + 1
      const c = shadowed ? RING[0] : d < S.r * 1.68 ? RING[2] : RING[1]
      const behind = dyr < 0
      if (behind) put(planets, x, y, c)
      else put(ringFront, x, y, c)
    }
  }
  sphere(planets, S, s => {
    const band = Math.sin(s.ny * 9 + 0.6) * 0.07
    return shade(lit(s.light) + band, s.th, SAT)
  })
}

const URA = ramp('ur', ['#0e2a30', '#2a7a88', '#6ac8d0', '#a8eef0'])
sphere(planets, body('uranus'), s => shade(lit(s.light), s.th, URA))

const NEP = ramp('ne', ['#0a1240', '#1a3a9a', '#3a6ad8', '#7aa0f0'])
sphere(planets, body('neptune'), s => {
  const spot = ((s.nx + 0.2) / 0.28) ** 2 + ((s.ny - 0.15) / 0.14) ** 2 < 1
  return shade(lit(s.light) - (spot ? 0.3 : 0), s.th, NEP)
})

// ---------------------------------------------------------------- Earth
// Orthographic view over Africa and Europe, continents tested against real coastlines.
const geo = JSON.parse(readFileSync(join(here, '..', 'data', 'ne_110m_land.geojson'), 'utf8'))
const rings = []
for (const f of geo.features) {
  const g = f.geometry
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates
  for (const poly of polys) for (const ring of poly) rings.push(ring)
}
function isLand(lon, lat) {
  let inside = false
  for (const ring of rings) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i]
      const [xj, yj] = ring[j]
      if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside
    }
  }
  return inside
}

const OCEAN = ramp('eo', ['#06102a', '#0e2e6a', '#1a56a8', '#2e7cd0', '#58a4e8'])
const GREEN = ramp('eg', ['#0e2414', '#225a26', '#3e8a34', '#6cb24c'])
const DESERT = ramp('ed', ['#2a1e10', '#7a5a2e', '#bf9852', '#e4c88a'])
const ICE = ramp('ei', ['#2a3448', '#8a9ab0', '#d8e4f4', '#ffffff'])
const ATMO = ramp('ea', ['#2a5ab8', '#5fb0ff', '#a8dcff'])

const E = body('earth')
const LON0 = 12
const LAT0 = 12
const rad = Math.PI / 180
const earth = makeGrid()
const desert = (lon, lat) =>
  (lat > 12 && lat < 32 && lon > -17 && lon < 58) || // Sahara and Arabia
  (lat > -30 && lat < -18 && lon > 15 && lon < 26) || // Kalahari
  (lat > -32 && lat < -18 && lon > 118 && lon < 145) || // Australian outback
  (lat > 38 && lat < 48 && lon > 52 && lon < 75) // Central Asia

sphere(earth, E, s => {
  // Back from the screen to latitude and longitude.
  const X = s.nx
  const Y = -s.ny
  const Z = s.nz
  const lat = Math.asin(Y * Math.cos(LAT0 * rad) + Z * Math.sin(LAT0 * rad)) / rad
  const lon = LON0 + Math.atan2(X, Z * Math.cos(LAT0 * rad) - Y * Math.sin(LAT0 * rad)) / rad
  const t = lit(s.light)
  // Clouds: thin streaks along the trade winds and the stormy south.
  const cloud =
    Math.sin(lon * 0.09 + lat * 0.2) * Math.sin(lat * 0.35 + lon * 0.03) > 0.72 ||
    (lat < -42 && lat > -58 && Math.sin(lon * 0.12) > 0.2)
  let c
  if (cloud && t > 0.35) c = shade(t, s.th, ICE.slice(1))
  else if (isLand(lon, lat)) {
    if (Math.abs(lat) > 62) c = shade(t, s.th, ICE)
    else c = shade(t, s.th, desert(lon, lat) ? DESERT : GREEN)
  } else if (Math.abs(lat) > 72) c = shade(t, s.th, ICE)
  else c = shade(t, s.th, OCEAN)
  // A thin bright limb where the air is lit.
  if (s.d > E.r - 1.1 && s.light > 0.15) c = ATMO[1]
  return c
})

// Atmosphere: a soft two-step halo, bright on the day side, faint on the night side.
for (let y = E.y - E.r - 4; y <= E.y + E.r + 4; y++) {
  for (let x = E.x - E.r - 4; x <= E.x + E.r + 4; x++) {
    const dx = x + 0.5 - E.x
    const dy = y + 0.5 - E.y
    const d = Math.hypot(dx, dy)
    if (d < E.r || d >= E.r + 3.2) continue
    const day = (dx * E.L.x + dy * E.L.y) / d / 0.78 // -1 night .. 1 day
    const th = bayer(x, y)
    const fade = (d - E.r) / 3.2
    if (day < -0.55) continue
    if (fade < 0.35) put(earth, x, y, day > 0.1 ? ATMO[2] : ATMO[0])
    else if (1 - fade > th * 1.2 && day > -0.2) put(earth, x, y, day > 0.4 ? ATMO[1] : ATMO[0])
  }
}

// ---------------------------------------------------------------- the Moon
// A small sprite at its own origin, moved by CSS along an orbit around Earth.
const MOON = ramp('mo', ['#3a3a4a', '#7c7c94', '#c4c4d6', '#ececf6'])
const MR = 3
const moonParts = {}
for (let y = -MR; y < MR; y++) {
  for (let x = -MR; x < MR; x++) {
    const d = Math.hypot(x + 0.5, y + 0.5)
    if (d >= MR) continue
    const t = (-(x + 0.5) - (y + 0.5)) / (MR * 1.4) + 0.55
    let c = shade(t, bayer(x, y), MOON)
    if ((x === -1 && y === -1) || (x === 1 && y === 0)) c = MOON[1]
    ;(moonParts[c] ??= []).push(`M${x} ${y}h1v1h-1z`)
  }
}
const moonSprite = Object.entries(moonParts)
  .map(([c, d]) => `<path class="${c}" d="${d.join('')}"/>`)
  .join('')

// Orbit: an ellipse seen nearly edge-on, tipped slightly. One keyframe per step,
// held with steps(1) so the Moon hops pixel to pixel.
const ORBIT = { rx: 28, ry: 8, slope: -0.2, steps: 120, period: 40 }
const orbitAt = t => {
  const a = t * Math.PI * 2
  const ox = Math.cos(a) * ORBIT.rx
  const oy = Math.sin(a) * ORBIT.ry + ox * ORBIT.slope
  return [Math.round(E.x + ox), Math.round(E.y + oy)]
}
const orbitFrames = Array.from({ length: ORBIT.steps + 1 }, (_, i) => {
  const [x, y] = orbitAt(i / ORBIT.steps)
  return `${+((i / ORBIT.steps) * 100).toFixed(2)}%{transform:translate(${x}px,${y}px)}`
}).join('')
const [restX, restY] = orbitAt(0.25)
// sin(angle) > 0 is the near half of the orbit: the Moon passes in front of Earth there.
const orbitCss = `
.moon{transform:translate(${restX}px,${restY}px);animation:orbit ${ORBIT.period}s steps(1) infinite;animation-delay:-${ORBIT.period / 4}s}
@keyframes orbit{${orbitFrames}}
.moon-back{opacity:0;animation-name:orbit,back}
.moon-front{animation-name:orbit,front}
@keyframes back{0%{opacity:0}50%{opacity:1}100%{opacity:1}}
@keyframes front{0%{opacity:1}50%{opacity:0}100%{opacity:0}}
`.trim()

// ---------------------------------------------------------------- stars
const keepClear = (x, y) =>
  Math.hypot(x - SUN.x, y - SUN.y) < SUN.r + 12 ||
  BODIES.some(b => Math.hypot(x - b.x, y - b.y) < b.r + (b.name === 'saturn' ? 24 : b.name === 'earth' ? 28 : 4))
ramp('st', ['#5a5c8c', '#c8d4ff', '#ffffff'])
let stars = ''
const dim = []
const mid = []
for (let i = 0; i < 260; i++) {
  const x = Math.floor(rand() * W)
  const y = Math.floor(rand() * H)
  if (keepClear(x, y)) continue
  ;(rand() < 0.7 ? dim : mid).push(`M${x} ${y}h1v1h-1z`)
}
stars += `<path class="st0" d="${dim.join('')}"/>`
for (let g = 0; g < 4; g++) {
  const d = []
  for (let i = 0; i < 14; i++) {
    const x = Math.floor(rand() * W)
    const y = Math.floor(rand() * H)
    if (keepClear(x, y)) continue
    d.push(`M${x} ${y}h1v1h-1z`)
  }
  stars += `<path class="st1 tw tw${g}" d="${d.join('')}"/>`
}
stars += `<path class="st1" d="${mid.join('')}"/>`
const big = [[150, 70], [196, 96], [262, 140], [84, 150], [128, 168], [12, 130], [230, 80], [40, 170]]
big
  .filter(([x, y]) => !keepClear(x, y))
  .forEach(([x, y], i) => {
    stars += `<g class="tw tw${i % 4}"><path class="st1" d="M${x - 1} ${y}h3v1h-3zM${x} ${y - 1}h1v3h-1z"/><path class="st2" d="M${x} ${y}h1v1h-1z"/></g>`
  })

// ---------------------------------------------------------------- rocket
const ROCKET = ['...a...', '..aaa..', '..aba..', '.aabaa.', '.aaaaa.', '.aaaaa.', 'caaaaac', 'cc...cc', '..d.d..', '..e.e..']
ramp('rk', ['#e8e8f4', '#5fd0ff', '#ff5f7a'])
ramp('fl', ['#ffcf4a', '#ff7a2a'])
const cls = { a: 'rk0', b: 'rk1', c: 'rk2', d: 'fl0', e: 'fl1' }
const rocketParts = {}
ROCKET.forEach((row, y) =>
  [...row].forEach((ch, x) => {
    if (ch !== '.') (rocketParts[cls[ch]] ??= []).push(`M${x} ${y}h1v1h-1z`)
  }),
)
const rocket = Object.entries(rocketParts)
  .map(([c, d]) => `<path class="${c}${c.startsWith('fl') ? ' flame' : ''}" d="${d.join('')}"/>`)
  .join('')

const shoot = `<g class="shoot"><path class="st2" d="M0 0h2v1h-2z"/><path class="st1" d="M-3 -1h3v1h-3z"/><path class="st0" d="M-7 -2h4v1h-4z"/></g>`

// ---------------------------------------------------------------- astronaut
// A little floating astronaut, drawn at 2x so each sprite pixel is 2x2 scene pixels.
const ASTRO = [
  '.....y......',
  '.....a......',
  '...wwwww....',
  '..wvvvvvw...',
  '.wvhvvvvvw..',
  '.wvvvvvvvw..',
  '.wwvvvvvww..',
  '..wwwwwww...',
  '.gwwwcwwwg..',
  '.gwwwwwwwg..',
  '..wwwwwww...',
  '..ww...ww...',
  '..bb...bb...',
]
ramp('as', ['#e8eaf6', '#23306a', '#7fc8ff', '#ffcf4a', '#9aa0c8', '#5fd0ff', '#ff5f7a', '#5a5c8c'])
const astroCls = { w: 'as0', v: 'as1', h: 'as2', y: 'as3', a: 'as4', g: 'as5', c: 'as6', b: 'as7' }
const astroParts = {}
ASTRO.forEach((row, y) =>
  [...row].forEach((ch, x) => {
    if (ch !== '.') (astroParts[astroCls[ch]] ??= []).push(`M${x * 2} ${y * 2}h2v2h-2z`)
  }),
)
const astro = Object.entries(astroParts)
  .map(([c, d]) => `<path class="${c}${c === 'as3' || c === 'as6' ? ' blink' : ''}" d="${d.join('')}"/>`)
  .join('')

// The astronaut wanders between random spots of open sky, on a loop long enough
// that the repeat goes unnoticed. Spots keep clear of the Sun, the planets and the
// rocket's flight line, and each hop travels a fair way. The path is a smooth
// Catmull-Rom curve through the spots (top-left of the sprite), sampled into
// keyframes held with steps(1) so it hops a pixel at a time.
const SPRITE = { w: 24, h: 26 }
const ROCKET_LINE = { x1: -20, y1: 150, x2: 340, y2: 110 }
let driftSeed = 2024
const driftRand = () => {
  driftSeed = (driftSeed * 1103515245 + 12345) >>> 0
  return driftSeed / 4294967296
}
function openSky(x, y, avoidRocket = true) {
  const cx = x + SPRITE.w / 2
  const cy = y + SPRITE.h / 2
  if (Math.hypot(cx - SUN.x, cy - SUN.y) < SUN.r + 26) return false
  for (const b of BODIES) {
    const pad = b.name === 'saturn' ? 36 : b.name === 'earth' ? 34 : 20
    if (Math.hypot(cx - b.x, cy - b.y) < b.r + pad) return false
  }
  const { x1, y1, x2, y2 } = ROCKET_LINE
  const lineDist = Math.abs((y2 - y1) * cx - (x2 - x1) * cy + x2 * y1 - y2 * x1) / Math.hypot(x2 - x1, y2 - y1)
  return !avoidRocket || lineDist > 26
}
// A hop is kept only if its straight path stays clear of the Sun and the planets.
const clearHop = ([ax, ay], [bx, by]) => {
  for (let k = 0; k <= 20; k++) {
    if (!openSky(ax + ((bx - ax) * k) / 20, ay + ((by - ay) * k) / 20, false)) return false
  }
  return true
}
let wander = []
for (let tries = 0; wander.length < 14 && tries < 400000; tries++) {
  // Stuck in a corner: start over from a new first spot.
  if (tries % 3000 === 2999) wander = []
  const x = Math.round(4 + driftRand() * (W - SPRITE.w - 8))
  const y = Math.round(4 + driftRand() * (H - SPRITE.h - 8))
  if (!openSky(x, y)) continue
  const last = wander[wander.length - 1]
  const hop = last ? Math.hypot(x - last[0], y - last[1]) : 100
  if (hop < 70 || hop > 170 || (last && !clearHop(last, [x, y]))) continue
  // The last spot must also hop cleanly back to the first, to close the loop.
  if (wander.length === 13 && !clearHop([x, y], wander[0])) continue
  wander.push([x, y])
}
const DRIFT = { points: wander, steps: 700, period: 420 }
function driftAt(t) {
  const P = DRIFT.points
  const n = P.length
  const f = t * n
  const i = Math.floor(f) % n
  const u = f - Math.floor(f)
  const [p0, p1, p2, p3] = [P[(i - 1 + n) % n], P[i], P[(i + 1) % n], P[(i + 2) % n]]
  const cr = k =>
    0.5 *
    (2 * p1[k] +
      (-p0[k] + p2[k]) * u +
      (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * u * u +
      (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * u * u * u)
  return [Math.round(cr(0)), Math.round(cr(1))]
}
{
  let blocked = 0
  for (let i = 0; i < DRIFT.steps; i++) if (!openSky(...driftAt(i / DRIFT.steps), false)) blocked++
  console.log(`drift: ${wander.length} spots, ${blocked}/${DRIFT.steps} frames near a planet`)
}
const driftFrames = Array.from({ length: DRIFT.steps + 1 }, (_, i) => {
  const [x, y] = driftAt(i / DRIFT.steps)
  return `${+((i / DRIFT.steps) * 100).toFixed(2)}%{transform:translate(${x}px,${y}px)}`
}).join('')
const [driftX, driftY] = DRIFT.points[0]
const driftCss = `.drift{transform:translate(${driftX}px,${driftY}px);animation:drift ${DRIFT.period}s steps(1) infinite}
@keyframes drift{${driftFrames}}`

// ---------------------------------------------------------------- assemble
const css = `
svg{background:#060410}
${Object.entries(PAL).map(([k, v]) => `.${k}{fill:${v}}`).join('')}
.corona{opacity:.75;animation:glow 7s ease-in-out infinite alternate}
@keyframes glow{0%{opacity:.55}100%{opacity:.9}}
.tw{animation:tw 4.8s steps(1) infinite}
.tw1{animation-duration:6.2s;animation-delay:-1.3s}
.tw2{animation-duration:5.4s;animation-delay:-2.9s}
.tw3{animation-duration:7.1s;animation-delay:-4.1s}
@keyframes tw{0%{opacity:1}45%{opacity:.35}60%{opacity:1}}
.rocket{animation:fly 80s steps(160) infinite}
@keyframes fly{0%{transform:translate(-20px,150px)}100%{transform:translate(340px,110px)}}
.flame{animation:fl 1.2s steps(1) infinite}
@keyframes fl{0%{opacity:1}50%{opacity:.55}}
.bob{animation:bob 5s steps(1) infinite}
@keyframes bob{0%{transform:translate(0,0)}25%{transform:translate(0,-1px)}50%{transform:translate(0,-2px)}75%{transform:translate(0,-1px)}}
.blink{animation:blink 2.6s steps(1) infinite}
@keyframes blink{0%{opacity:1}70%{opacity:.4}}
.shoot{opacity:0;animation:sh 17s steps(24) infinite}
@keyframes sh{0%{opacity:0;transform:translate(150px,60px)}94%{opacity:0;transform:translate(150px,60px)}95%{opacity:1;transform:translate(150px,60px)}100%{opacity:0;transform:translate(240px,90px)}}
${orbitCss}
${driftCss}
`.trim()

const svg = [
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" shape-rendering="crispEdges">`,
  `<style>${css}</style>`,
  `<!-- sky -->`,
  skyBands,
  runs(neb),
  `<!-- stars -->`,
  stars,
  shoot,
  `<!-- orbits -->`,
  runs(orbits),
  `<!-- sun -->`,
  `<g class="corona">${runs(corona)}</g>`,
  runs(sun),
  `<!-- planets -->`,
  runs(planets),
  runs(ringFront),
  `<!-- earth and moon -->`,
  `<g class="moon moon-back">${moonSprite}</g>`,
  runs(earth),
  `<g class="moon moon-front">${moonSprite}</g>`,
  `<!-- astronaut -->`,
  `<g class="drift"><g class="bob">${astro}</g></g>`,
  `<!-- rocket -->`,
  `<g class="rocket"><g transform="rotate(-8)">${rocket}</g></g>`,
  `</svg>`,
].join('')

const out = `// Generated by scripts/make-scene.mjs. Edit the generator, not this file.\nexport const SCENE = ${JSON.stringify(svg)}\n`
writeFileSync(join(here, '..', 'hooks', 'scene.ts'), out)
console.log(`scene: ${svg.length} characters`)
console.log(BODIES.map(b => `${b.name} (${b.x},${b.y})`).join('  '))
