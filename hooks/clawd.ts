import { STOPS } from './rainbow'
import { room } from './sky'
import type { Sky } from './sky'

// The little Claude at its desk, as one SVG: laptop on the left, Claude standing on the desk on the right,
// in its room when it is at work: a window on the sky of the hour behind it, a desk lamp, the floor.
// Claude is drawn around its feet (0, 0) and scaled there, so a bigger model is a bigger Claude at the same desk.
// Each pose is a small scene: what the arms do, what the laptop shows and what moves around the desk.

export type Pose =
  | 'code'
  | 'write'
  | 'read'
  | 'search'
  | 'run'
  | 'test'
  | 'install'
  | 'browse'
  | 'move'
  | 'copy'
  | 'trash'
  | 'work'
  | 'think'
  | 'wait'
  | 'done'
  | 'fail'
  | 'idle'
export type Icon =
  | 'book'
  | 'search'
  | 'pencil'
  | 'code'
  | 'terminal'
  | 'flask'
  | 'box'
  | 'globe'
  | 'folder'
  | 'copy'
  | 'trash'
  | 'hourglass'
  | 'check'
  | 'bang'
  | 'zzz'

const BODY = '#D97757'
const SHADE = '#BD5F3D'
const LINE = '#9C4A2C'
const EYE = '#2B1A12'
const W = 'stroke="#fff" fill="none" stroke-linecap="round" stroke-linejoin="round"'
const loop = (values: string, dur: string) => `values="${values}" dur="${dur}" repeatCount="indefinite"`
// A loop whose steps fall at the given points of its cycle, from 0 to 1.
const at = (values: string, keyTimes: string, dur: string) => `${loop(values, dur)} keyTimes="${keyTimes}"`
const shift = (values: string, dur: string, keyTimes?: string) =>
  `<animateTransform attributeName="transform" type="translate" ${keyTimes ? at(values, keyTimes, dur) : loop(values, dur)}/>`
const fade = (values: string, keyTimes: string, dur: string) => `<animate attributeName="opacity" ${at(values, keyTimes, dur)}/>`
// Shows up at point t of the cycle and stays until it starts over.
const shown = (t: number, dur: string) => fade('0;0;1;1', `0;${t.toFixed(2)};${t.toFixed(2)};1`, dur)
// Rounds a computed coordinate, so the markup holds 48.7 and not 48.699999999999996.
const f = (v: number) => Math.round(v * 100) / 100

// An eye that blinks now and then.
const eye = (x: number, y: number) =>
  `<rect x="${x}" y="${y}" width="3.4" height="5.6" rx="1.5" fill="${EYE}"><animate attributeName="height" ${at('5.6;5.6;0.8;5.6', '0;0.9;0.95;1', '3.4s')}/><animate attributeName="y" ${at(`${y};${y};${f(y + 2.4)};${y}`, '0;0.9;0.95;1', '3.4s')}/></rect>`

// A glance aside now and then, so the eyes never stay fixed.
const DRIFT = shift('0 0;0 0;0.9 0;0.9 0;-0.7 0.3;-0.7 0.3;0 0', '5.2s', '0;0.3;0.34;0.6;0.64;0.9;1')

// The thinking and waiting poses live on one long cycle each, every part on the same clock: see PONDER and PATIENCE.
const PONDER = '12s'
const PATIENCE = '10s'

const EYES = {
  // Looking down at the laptop.
  down: `<g>${DRIFT}${eye(-10, -24)}${eye(4, -24)}</g>`,
  // Looking at the screen, on its left.
  screen: `<g>${DRIFT}${eye(-12.5, -25)}${eye(1.5, -25)}</g>`,
  // Running along the lines.
  reading: `<g>${shift('0 0;1.4 0;0 0', '1.3s')}${eye(-12.5, -25)}${eye(1.5, -25)}</g>`,
  // Following the throw, on its right.
  right: eye(-7, -25) + eye(7.5, -25),
  // Up toward its bubble, along its walk, around, up at its raised hand, back, down at the keys, up again.
  think: `<g>${shift('-2.2 -2;-2.2 -2;2 0;2 0;-2 0;-2 0;0 -2;0 -2;-2 0;-2 0;-3 1.5;-3 1.5;-1 -2;-1 -2;-2.2 -2', PONDER, '0;0.14;0.16;0.29;0.31;0.37;0.38;0.45;0.46;0.58;0.6;0.79;0.81;0.98;1')}${eye(-8.5, -25)}${eye(5, -25)}</g>`,
  // Eyes shut, patient; then open, up at the hourglass, along its stroll, around, and shut again.
  wait:
    `<g>${fade('1;1;0;0;1;1', '0;0.3;0.31;0.79;0.8;1', PATIENCE)}<path d="M-11 -22h6M5 -22h6" stroke="${EYE}" stroke-width="2.2" stroke-linecap="round"/></g>` +
    `<g opacity="0">${fade('0;0;1;1;0;0', '0;0.3;0.31;0.79;0.8;1', PATIENCE)}<g>${shift('2.5 -2.5;2.5 -2.5;2 0;2 0;-2 0;2 -1;2 -1;-2 0;-2 0', PATIENCE, '0;0.39;0.41;0.55;0.57;0.6;0.64;0.66;1')}${eye(-9.5, -25)}${eye(4.5, -25)}</g></g>`,
  // The mascot's happy face: > <
  done: `<path d="M-11 -25.5l5 3.5-5 3.5M11 -25.5l-5 3.5 5 3.5" stroke="${EYE}" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`,
  fail: `<path d="M-11 -25l5 5m0-5l-5 5M6 -25l5 5m0-5l-5 5" stroke="${EYE}" stroke-width="2" stroke-linecap="round"/>`,
  idle: `<path d="M-11 -21q3 2.6 6 0M5 -21q3 2.6 6 0" stroke="${EYE}" stroke-width="2" fill="none" stroke-linecap="round"/>`,
}

const ARM_L = `<rect x="-22" y="-23.5" width="5.5" height="7" rx="1.6" fill="${SHADE}" stroke="${LINE}"/>`
const ARM_R = `<rect x="16.5" y="-23.5" width="5.5" height="7" rx="1.6" fill="${SHADE}" stroke="${LINE}"/>`
// Typing: both hands, one after the other.
const TAP = shift('0 0;0 -2.4;0 0', '0.34s')
const TAP_LATE = shift('0 -2.4;0 0;0 -2.4', '0.34s')
// Lifting the file off the screen.
const LIFT = shift('0 0;0 -4;0 0;0 0', '1.6s', '0;0.12;0.32;1')
// A click now and then.
const CLICK = shift('0 0;0 0;0 -1.8;0 0;0 0', '2s', '0;0.6;0.68;0.76;1')
// A to-and-fro inside chosen stretches of a cycle, still outside them: [from, to, step, lift, starts up] each, in order.
type Span = [from: number, to: number, step: number, lift: string, isUp: boolean]
const steps = (spans: Span[], dur: string) => {
  const times = ['0']
  const values = ['0 0']
  for (const [a, b, step, lift, isUp] of spans) {
    times.push(a.toFixed(3))
    values.push('0 0')
    let up = isUp
    for (let t = a + step; t < b - step / 2; t += step) {
      times.push(t.toFixed(3))
      values.push(up ? lift : '0 0')
      up = !up
    }
    times.push(b.toFixed(3))
    values.push('0 0')
  }
  times.push('1')
  values.push('0 0')
  return `<animateTransform attributeName="transform" type="translate" additive="sum" values="${values.join(';')}" keyTimes="${times.join(';')}" dur="${dur}" repeatCount="indefinite"/>`
}
// How far it walks along the desk, to its right end and back.
const STROLL = 14
// Its feet in turn while it walks, and its arms swinging the other way.
const stride = (spans: [number, number][], isUp: boolean, dur: string, lift = '0 -1.8') =>
  steps(spans.map(([a, b]): Span => [a, b, 0.025, lift, isUp]), dur)

// Thinking: a look up at its bubble, off to the end of the desk, a look around and a scratch of the head, back to the laptop for a few keys, a look up.
const PACE: [number, number][] = [[0.15, 0.3], [0.45, 0.58]]
const KEYS: [number, number] = [0.61, 0.79]
// The hand goes up beside its head, outside the body, and scratches.
const SCRATCH = `<animateTransform attributeName="transform" type="translate" additive="sum" ${at('0 0;0 0;0 -9;0 -7;0 -9;0 -7;0 -9;0 0;0 0', '0;0.31;0.33;0.355;0.38;0.405;0.43;0.45;1', PONDER)}/>`
// Waiting: still, tapping a foot; a look at the hourglass, a stroll to the end of the desk and back; tapping again.
const ROAM: [number, number][] = [[0.4, 0.55], [0.65, 0.8]]
const TAPPING: [number, number][] = [[0.05, 0.28], [0.83, 0.97]]

// Winding up and throwing, toward the bin on its right.
const THROW = `<animateTransform attributeName="transform" type="rotate" ${at('0 17 -22;30 17 -22;-75 17 -22;-75 17 -22;0 17 -22;0 17 -22', '0;0.1;0.18;0.26;0.45;1', '1.5s')}/>`

const ICONS: Record<Icon, string> = {
  book: `<path d="M108 11c-1.6-1.3-3.6-1.8-5.6-1.6v8.6c2-.2 4 .3 5.6 1.6 1.6-1.3 3.6-1.8 5.6-1.6V9.4c-2-.2-4 .3-5.6 1.6zM108 11v8.6" stroke-width="1.3" ${W}/>`,
  search: `<circle cx="107" cy="13" r="3.6" stroke-width="1.9" ${W}/><path d="M109.7 15.7l3 3" stroke-width="1.9" ${W}/>`,
  pencil: `<path d="M103 19.5l1-4.2 7.2-7.2 3.2 3.2-7.2 7.2z" fill="#fff"/>`,
  code: `<path d="M104.5 10.5l-3 3.5 3 3.5M111.5 10.5l3 3.5-3 3.5M109.2 9.5l-2.4 9" stroke-width="1.7" ${W}/>`,
  terminal: `<path d="M103 10l3.6 3.6-3.6 3.6" stroke-width="1.9" ${W}/><path d="M108.4 17.4h4.8" stroke-width="1.9" ${W}/>`,
  flask: `<path d="M106 9.2h4M106.8 9.2v3.6l-3.4 5.4c-.3.6 0 1.1.7 1.1h7.8c.7 0 1-.5.7-1.1l-3.4-5.4V9.2" stroke-width="1.4" ${W}/>`,
  box: `<path d="M108 9l4.6 2.4v5.2L108 19l-4.6-2.4v-5.2zM103.4 11.4l4.6 2.4 4.6-2.4M108 13.8V19" stroke-width="1.3" ${W}/>`,
  globe: `<circle cx="108" cy="14" r="5" stroke-width="1.4" ${W}/><path d="M103 14h10M108 9c-2.6 3-2.6 7 0 10M108 9c2.6 3 2.6 7 0 10" stroke-width="1.1" ${W}/>`,
  folder: `<path d="M102.5 10.5h3.6l1.4 1.5h6v6.5h-11z" fill="#fff"/>`,
  copy: `<rect x="102.8" y="11.6" width="6.6" height="6.6" rx="1" stroke-width="1.5" ${W}/><path d="M105.6 9.4h5.8v5.8" stroke-width="1.5" ${W}/>`,
  trash: `<path d="M103.5 11.2h9M106.3 11.2V9.8h3.4v1.4M104.6 11.2l.7 7.6h5.4l.7-7.6" stroke-width="1.5" ${W}/>`,
  hourglass: `<path d="M104 9h8M104 19h8M105 9.5c0 3 6 3 6 4.5s-6 1.5-6 4.5M111 9.5c0 3-6 3-6 4.5s6 1.5 6 4.5" stroke-width="1.4" ${W}/>`,
  check: `<path d="M104 14.5l2.8 2.8 5.6-6" stroke-width="2.3" ${W}/>`,
  bang: `<path d="M108 9.2v5.8" stroke-width="2.3" ${W}/><circle cx="108" cy="18.6" r="1.3" fill="#fff"/>`,
  zzz: `<path d="M104.6 10.4h6.2l-6.2 7.2h6.2" stroke-width="1.9" ${W}/>`,
}

// Three dots rising from the head while it thinks.
const THOUGHT = [
  [-22, -38, 1.6, '0s'],
  [-27, -44, 2.1, '0.25s'],
  [-33, -51, 2.7, '0.5s'],
]
  .map(
    ([x, y, r, begin]) =>
      `<circle cx="${x}" cy="${y}" r="${r}" fill="#9AA3AF" opacity="0"><animate attributeName="opacity" values="0;1;0" dur="1.5s" begin="${begin}" repeatCount="indefinite"/></circle>`,
  )
  .join('')

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

// The thought bubble beside the drawing, in an SVG of its own, its tail toward Claude, as wide as a narrow column holds:
// it pops up, then shows its phrases in turn, each typed out line by line before fading for the next.
// Always the same height, whatever it says, so the panel never moves when its words change: a long phrase gets a
// smaller font and more lines instead, and only what does not fit even at the smallest ends in …
const SAY_W = 156
const SAY_H = 46
// The room for the text: the bubble less its tail and a thin margin.
const SAY_ROOM_W = SAY_W - 6 - 8
const SAY_ROOM_H = SAY_H - 6
// The sizes tried, the biggest first.
const SAY_FONTS = [12.5, 11, 10, 9, 8.5]
// About how wide a semibold Segoe UI letter is, in its size: thin ones, wide ones, capitals, the rest.
const em = (c: string) => (/[ilj.,:;'’!|()\s]/.test(c) ? 0.3 : /[mwMW]/.test(c) ? 0.86 : /[A-ZÀ-Þ]/.test(c) ? 0.68 : 0.54)
const widthOf = (s: string, font: number) => [...s].reduce((w, c) => w + em(c), 0) * font
// A phrase on lines no wider than the room, by words; a word too long is split, and what does not fit ends in …
const wrapPx = (text: string, font: number, max: number) => {
  const room = SAY_ROOM_W
  const words = text.split(/\s+/).filter(Boolean).flatMap(w => {
    const parts: string[] = []
    for (const c of w) {
      const last = parts[parts.length - 1]
      if (last !== undefined && widthOf(last + c, font) <= room) parts[parts.length - 1] = last + c
      else parts.push(c)
    }
    return parts
  })
  const lines: string[] = []
  for (const w of words) {
    const last = lines[lines.length - 1]
    if (last !== undefined && widthOf(`${last} ${w}`, font) <= room) lines[lines.length - 1] = `${last} ${w}`
    else lines.push(w)
  }
  if (lines.length <= max) return lines
  const kept = lines.slice(0, max)
  let end = kept[max - 1]!
  while (end.length > 0 && widthOf(`${end}…`, font) > room) end = end.slice(0, -1)
  kept[max - 1] = `${end.trimEnd()}…`
  return kept
}
const fit = (phrase: string) => {
  const sizes = SAY_FONTS.map(font => {
    const lh = font * 1.15
    const max = Math.max(1, Math.floor(SAY_ROOM_H / lh))
    return { font, lh, lines: wrapPx(phrase, font, max) }
  })
  // The biggest size that holds the whole phrase, every letter of it; else the smallest, ending in …
  const bare = (s: string) => s.replace(/\s+/g, '')
  return sizes.find(z => bare(z.lines.join('')) === bare(phrase)) ?? sizes[sizes.length - 1]!
}
export const say = (phrases: string[]) => {
  const n = phrases.length
  const all = phrases.map(fit)
  const h = SAY_H
  const mid = h / 2
  const cx = f(6 + (SAY_W - 6) / 2)
  const dur = `${n * 4.5}s`
  const t = (v: number) => v.toFixed(3)
  const texts = all
    .map(({ font, lh, lines }, k) => {
      const a = k / n
      const b = (k + 1) / n
      const e = (b - a) * 0.05
      const first = mid - (lines.length * lh) / 2 + font * 0.85
      const rows = lines.map((line, j) => {
        const y = f(first + j * lh)
        const w = f(Math.min(SAY_ROOM_W + 6, widthOf(line, font) + 8))
        // Each line's turn to be typed, in the first third of the phrase's time.
        const from = t(a + (b - a) * (0.03 + (0.3 * j) / lines.length))
        const to = t(a + (b - a) * (0.03 + (0.3 * (j + 1)) / lines.length))
        return {
          text: `<text x="${cx}" y="${y}" text-anchor="middle" font-size="${font}" font-weight="600" font-family="Segoe UI, system-ui, sans-serif" fill="${EYE}">${esc(line)}</text>`,
          reveal: `<rect x="${f(cx - w / 2)}" y="${f(y - font)}" width="0" height="${f(font + 4)}"><animate attributeName="width" ${at(`0;0;${w};${w}`, `0;${from};${to};1`, dur)}/></rect>`,
        }
      })
      const shownFor = n > 1 ? fade('0;0;1;1;0;0', `0;${t(a)};${t(a + e)};${t(b - e)};${t(b)};1`, dur) : ''
      return `<clipPath id="tk${k}">${rows.map(r => r.reveal).join('')}</clipPath><g clip-path="url(#tk${k})" opacity="${n > 1 ? 0 : 1}">${shownFor}${rows.map(r => r.text).join('')}</g>`
    })
    .join('')
  const source =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SAY_W} ${h}" width="${SAY_W}" height="${h}">` +
    // No fade in: drawn again at each new phrase, a bubble that came up from nothing blinked.
    `<g>` +
    `<path d="M7 9L1 13.5L7 18z" fill="#F4F1EC"/><rect x="6" y="0.5" width="${SAY_W - 6.5}" height="${h - 1}" rx="10" fill="#F4F1EC"/>${texts}</g></svg>`
  // Its size goes with it: the desktop draws an Svg given no size in a frame as wide as its column and of a fixed height,
  // the bubble blown up and centred in it, with a gap above and below.
  return { source, width: SAY_W, height: h }
}

const CROWN =`<path d="M-7.5 -33v-7.5l3.75 3.5L0 -42l3.75 5 3.75-3.5v7.5z" fill="#F2C94C" stroke="#C9A227" stroke-width="1" stroke-linejoin="round"/>`

// The laptop's screen, inside its frame, and its lines of text.
const LOGO = `<path d="M34 52.5v10M29 57.5h10M30.5 54l7 7M37.5 54l-7 7" stroke="${BODY}" stroke-width="1.6" stroke-linecap="round"/>`
const display = (fill: string, inner: string) => `<rect x="16.5" y="47.5" width="35" height="19" rx="1.5" fill="${fill}"/>${inner}`
const ROWS = [49.4, 52.4, 55.4, 58.4, 61.4]
const bar = (x: number, y: number, w: number, fill: string, inner = '') =>
  `<rect x="${x}" y="${y}" width="${w}" height="1.8" rx="0.9" fill="${fill}">${inner}</rect>`
const BLINK = `<animate attributeName="opacity" values="1;0" dur="0.8s" calcMode="discrete" repeatCount="indefinite"/>`
const caret = (x: number, y: number, fill: string) => `<rect x="${x}" y="${y}" width="1.3" height="2.4" fill="${fill}">${BLINK}</rect>`
// Lines that appear one after another as they are typed, the caret running along each, then start over.
const typed = (rows: [x: number, w: number, fill: string][], caretFill: string) => {
  // The caret's x at each step: along a line while it is typed, held until the next one starts, then at its head.
  const times = ['0']
  const xs = [rows[0]![0]]
  const starts: string[] = []
  const lines = rows
    .map(([x, w, fill], i) => {
      const from = (0.02 + i * 0.14).toFixed(2)
      const to = (0.14 + i * 0.14).toFixed(2)
      if (i > 0) {
        times.push(from)
        xs.push(xs[xs.length - 1]!)
        starts.push(from)
      }
      times.push(from, to)
      xs.push(x, x + w)
      return bar(x, ROWS[i]!, w, fill, `<animate attributeName="width" ${at(`0;0;${w};${w}`, `0;${from};${to};1`, '2.6s')}/>`)
    })
    .join('')
  times.push('1')
  xs.push(xs[xs.length - 1]!)
  const ys = rows.map((_, i) => f(ROWS[i]! - 0.3))
  return (
    lines +
    `<rect x="${f(xs[xs.length - 1]! + 0.6)}" y="${ys[ys.length - 1]}" width="1.3" height="2.4" fill="${caretFill}">` +
    `<animate attributeName="x" ${at(xs.map(x => f(x + 0.6)).join(';'), times.join(';'), '2.6s')}/>` +
    `<animate attributeName="y" values="${ys.join(';')}" keyTimes="0;${starts.join(';')}" dur="2.6s" calcMode="discrete" repeatCount="indefinite"/>${BLINK}</rect>`
  )
}
const page = (fill: string) => [30, 26, 31, 24, 29].map((w, i) => bar(18.5, ROWS[i]!, w, fill)).join('')
const prompt = (y: number) =>
  `<path d="M18.3 ${y}l1.6 1.1-1.6 1.1" stroke="#3FB950" stroke-width="0.9" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`
const tick = (y: number, t: number) =>
  `<rect x="18.3" y="${y}" width="2.6" height="2.6" rx="0.6" fill="none" stroke="#8B949E" stroke-width="0.6"/><path d="M18.8 ${f(y + 1.4)}l0.8 0.8 1.6-1.9" stroke="#3FB950" stroke-width="0.9" fill="none" stroke-linecap="round" stroke-linejoin="round">${shown(t, '2.4s')}</path>`

const LENS = `<circle r="4.2" fill="#fff" fill-opacity="0.4" stroke="${EYE}" stroke-width="1.3"/><path d="M3 3l3.4 3.4" stroke="${EYE}" stroke-width="1.8" stroke-linecap="round"/>`
const BOX = `<rect x="-4.5" y="-4.5" width="9" height="9" rx="1" fill="#C69C6D" stroke="#8A5A3B" stroke-width="0.8"/><path d="M-4.5 -1.5h9M-1 -4.5v3" stroke="#8A5A3B" stroke-width="0.8"/>`
const FOLDER = `<path d="M-9 -7h6.5l2 2h9.5v12h-18z" fill="#C9922B"/><rect x="-9" y="-4" width="18" height="11" rx="1.5" fill="#F2C94C"/>`
const BALL = `<circle r="2.4" fill="#fff" stroke="#B8BEC9" stroke-width="0.6"/><path d="M-1.2 -0.6l1 0.8 1-1.1M-0.8 1.1l1.4-0.5" stroke="#B8BEC9" stroke-width="0.5" fill="none" stroke-linecap="round"/>`
const doc = (stroke: string) =>
  `<path d="M-3 -4h4.2l1.8 1.8v6.2h-6z" fill="#fff" stroke="${stroke}" stroke-width="0.6" stroke-linejoin="round"/><path d="M-1.6 -0.8h3.2M-1.6 0.9h3.2M-1.6 2.6h2" stroke="${stroke}" stroke-width="0.55" stroke-linecap="round"/>`

// A move takes the file off the screen, a copy leaves it there; either way one flies to the folder at the top left.
const onScreen = (isCopy: boolean) =>
  display('#F5F6F8', `<g transform="translate(34 56) scale(1.3)">${isCopy ? '' : fade('1;1;0;0;1', '0;0.1;0.1;0.95;1', '1.6s')}${doc('#9AA1AD')}</g>`)
const flight = (stroke: string) =>
  [
    `<g transform="translate(13 27)"><g><animateTransform attributeName="transform" type="scale" ${at('1;1;1.14;1;1', '0;0.72;0.8;0.9;1', '1.6s')}/>${FOLDER}</g></g>`,
    `<g><animateMotion path="M34 55Q31 14 13 26" dur="1.6s" repeatCount="indefinite" keyPoints="0;0;1;1" keyTimes="0;0.1;0.75;1" calcMode="linear"/>`,
    `<g>${fade('0;0;1;1;0;0', '0;0.09;0.1;0.7;0.76;1', '1.6s')}<animateTransform attributeName="transform" type="scale" ${at('1.3;1.3;0.8;0.8', '0;0.1;0.75;1', '1.6s')}/>${doc(stroke)}</g></g>`,
  ].join('')

// A ball of paper from its right hand into the bin, whose lid opens for it. Drawn before the bin, the ball drops inside.
const bin = (scale: number) => {
  const x = f(80 + 24 * scale)
  const y = f(71 - 22.5 * scale)
  return [
    `<g><animateMotion path="M${x} ${y}Q${f((x + 109) / 2)} ${f(Math.min(y, 57) - 14)} 109 57L109 64" dur="1.5s" repeatCount="indefinite" keyPoints="0;0;0.82;1;1" keyTimes="0;0.2;0.5;0.6;1" calcMode="linear"/>`,
    `<g>${fade('0;0;1;1;0;0', '0;0.19;0.2;0.58;0.6;1', '1.5s')}<animateTransform attributeName="transform" type="rotate" ${loop('0;360', '0.5s')}/>${BALL}</g></g>`,
    `<path d="M103.6 60h10.8l-1.2 11h-8.4z" fill="#8B949E" stroke="#6E7681" stroke-width="0.8" stroke-linejoin="round"/>`,
    `<path d="M106.6 62.5v6.5M109 62.5v6.5M111.4 62.5v6.5" stroke="#6E7681" stroke-width="0.7" stroke-linecap="round"/>`,
    `<g><animateTransform attributeName="transform" type="rotate" ${at('0 115 59;0 115 59;-38 115 59;-38 115 59;0 115 59;0 115 59', '0;0.3;0.38;0.6;0.7;1', '1.5s')}/>`,
    `<rect x="102.5" y="57.8" width="13" height="2.2" rx="1" fill="#A2AAB4" stroke="#6E7681" stroke-width="0.8"/><rect x="107.2" y="56.3" width="3.6" height="1.7" rx="0.8" fill="#6E7681"/></g>`,
  ].join('')
}

type Scene = {
  eyes: keyof typeof EYES
  left?: string
  right?: string
  // What the laptop shows; its logo when absent.
  screen?: (accent: string) => string
  // What moves around the desk, in front of the rest.
  around?: (scale: number, accent: string) => string
  // Where Claude goes along the desk, its halo with it.
  walk?: string
  // What each of its four feet does, from left to right.
  legs?: string[]
}

const SCENES: Record<Pose, Scene> = {
  code: {
    eyes: 'down',
    left: TAP,
    right: TAP_LATE,
    screen: () =>
      display(
        '#1E2230',
        typed([
          [18.5, 14, '#C792EA'],
          [21, 22, '#82AAFF'],
          [21, 17, '#C3E88D'],
          [23.5, 19, '#F78C6C'],
          [18.5, 8, '#C792EA'],
        ], '#fff'),
      ),
  },
  write: {
    eyes: 'down',
    left: TAP,
    right: TAP_LATE,
    screen: () =>
      display(
        '#FFFFFF',
        typed([
          [18.5, 15, '#6E7681'],
          [18.5, 30, '#B8BEC9'],
          [18.5, 27, '#B8BEC9'],
          [18.5, 31, '#B8BEC9'],
          [18.5, 14, '#B8BEC9'],
        ], '#6E7681'),
      ),
  },
  // A band going down the page, line by line.
  read: {
    eyes: 'reading',
    left: CLICK,
    screen: a =>
      display(
        '#FFFFFF',
        `<rect x="17.5" y="48.7" width="33" height="3.2" rx="1" fill="${a}" opacity="0.3"><animate attributeName="y" values="48.7;51.7;54.7;57.7;60.7" dur="3s" calcMode="discrete" repeatCount="indefinite"/></rect>${page('#C2C8D2')}`,
      ),
  },
  // A magnifier going over the page, a match lighting up.
  search: {
    eyes: 'reading',
    right: CLICK,
    screen: a =>
      display(
        '#FFFFFF',
        page('#C2C8D2') +
          bar(18.5, ROWS[2]!, 14, '#C2C8D2', `<animate attributeName="fill" ${loop(`#C2C8D2;${a};#C2C8D2`, '1.5s')}/>`) +
          `<g><animateMotion path="M24 53L41 51L44 60L27 61Z" dur="3s" repeatCount="indefinite"/>${LENS}</g>`,
      ),
  },
  // A command typed at the prompt, its output, the prompt again.
  run: {
    eyes: 'down',
    left: TAP,
    right: TAP_LATE,
    screen: () =>
      display(
        '#0D1117',
        prompt(49.7) +
          bar(21.5, ROWS[0]!, 17, '#E6EDF3', `<animate attributeName="width" ${at('0;17;17', '0;0.3;1', '2.4s')}/>`) +
          [26, 20, 23].map((w, i) => bar(18.5, ROWS[i + 1]!, w, '#8B949E', shown(0.4 + i * 0.1, '2.4s'))).join('') +
          `<g>${shown(0.7, '2.4s')}${prompt(61.7)}${caret(21.5, 61.1, '#E6EDF3')}</g>`,
      ),
  },
  // The checks turning green one by one.
  test: {
    eyes: 'screen',
    screen: () =>
      display(
        '#0D1117',
        [18, 14, 20, 12].map((w, i) => tick(f(ROWS[i]! - 0.4), 0.15 + i * 0.17) + bar(22.6, ROWS[i]!, w, '#8B949E')).join('') +
          bar(18.3, ROWS[4]!, 13, '#3FB950', shown(0.85, '2.4s')),
      ),
  },
  // A parcel dropping onto the laptop, then its progress bar filling.
  install: {
    eyes: 'screen',
    screen: a =>
      display(
        '#F5F6F8',
        `<path d="M34 49.5v4.2M31.9 51.7l2.1 2.1 2.1-2.1" stroke="${a}" stroke-width="1.1" fill="none" stroke-linecap="round" stroke-linejoin="round">${shift('0 -0.8;0 0.8;0 -0.8', '0.8s')}</path>` +
          `<rect x="21" y="58" width="26" height="3" rx="1.5" fill="#DDE1E7"/><rect x="21" y="58" width="26" height="3" rx="1.5" fill="${a}"><animate attributeName="width" ${at('0;0;26;26', '0;0.45;0.95;1', '2s')}/></rect>`,
      ),
    around: () =>
      `<g transform="translate(34 40.5)"><g>${shift('0 -40;0 0;0 -2;0 0;0 0', '2s', '0;0.3;0.36;0.42;1')}${fade('0;1;1;0;0', '0;0.08;0.45;0.55;1', '2s')}${BOX}</g></g>`,
  },
  // A page loading, its bar running across the top.
  browse: {
    eyes: 'screen',
    left: CLICK,
    screen: a =>
      display(
        '#FFFFFF',
        `<rect x="16.5" y="47.5" width="35" height="3.8" rx="1.5" fill="#E3E6EB"/>` +
          ['#FF5F57', '#FEBC2E', '#28C840'].map((c, i) => `<circle cx="${f(18.7 + i * 2.1)}" cy="49.4" r="0.75" fill="${c}"/>`).join('') +
          `<rect x="25.5" y="48.5" width="24" height="1.8" rx="0.9" fill="#fff"/>` +
          `<rect x="16.5" y="51.3" width="35" height="0.9" fill="${a}"><animate attributeName="width" ${at('0;35;35', '0;0.55;1', '2s')}/>${fade('1;1;0;0', '0;0.55;0.65;1', '2s')}</rect>` +
          `<g>${fade('0;0;1;1', '0;0.55;0.65;1', '2s')}<rect x="18.5" y="53.3" width="12" height="11" rx="1" fill="#DCE3EE"/>${[16, 13, 15, 10].map((w, i) => bar(32.5, ROWS[i + 1]!, w, '#C2C8D2')).join('')}</g>`,
      ),
  },
  move: { eyes: 'screen', left: LIFT, screen: () => onScreen(false), around: () => flight('#9AA1AD') },
  copy: { eyes: 'screen', left: LIFT, screen: () => onScreen(true), around: (_, a) => flight(a) },
  trash: { eyes: 'right', right: THROW, around: scale => bin(scale) },
  work: { eyes: 'down', left: TAP },
  // Pacing while it thinks, then back at the laptop: its screen wakes up while it types a few lines.
  think: {
    eyes: 'think',
    walk: shift(`0 0;0 0;${STROLL} 0;${STROLL} 0;0 0;-3 0;-3 0;0 0;0 0`, PONDER, '0;0.15;0.3;0.45;0.58;0.61;0.79;0.82;1'),
    legs: [true, false, true, false].map(isUp => stride(PACE, isUp, PONDER)),
    left: steps([...PACE.map(([a, b]): Span => [a, b, 0.025, '0 -1', false]), [...KEYS, 0.014, '0 -2.4', true]], PONDER),
    right: steps([...PACE.map(([a, b]): Span => [a, b, 0.025, '0 -1', true]), [...KEYS, 0.014, '0 -2.4', false]], PONDER) + SCRATCH,
    screen: () =>
      LOGO +
      `<g opacity="0">${fade('0;0;1;1;0;0', `0;0.6;${KEYS[0]};${KEYS[1]};0.8;1`, PONDER)}${display(
        '#1E2230',
        typed([
          [18.5, 14, '#C792EA'],
          [21, 22, '#82AAFF'],
          [21, 17, '#C3E88D'],
          [18.5, 8, '#C792EA'],
        ], '#fff'),
      )}</g>`,
  },
  // Waiting: a foot tapping, then a stroll down the desk and back.
  wait: {
    eyes: 'wait',
    walk: shift(`0 0;0 0;${STROLL} 0;${STROLL} 0;0 0;0 0`, PATIENCE, '0;0.4;0.55;0.65;0.8;1'),
    legs: [
      stride(ROAM, true, PATIENCE),
      stride(ROAM, false, PATIENCE),
      stride(ROAM, true, PATIENCE),
      steps(
        [
          [...TAPPING[0]!, 0.03, '0 -1.6', true],
          ...ROAM.map(([a, b]): Span => [a, b, 0.025, '0 -1.8', false]),
          [...TAPPING[1]!, 0.03, '0 -1.6', true],
        ],
        PATIENCE,
      ),
    ],
    left: stride(ROAM, false, PATIENCE, '0 -1'),
    right: stride(ROAM, true, PATIENCE, '0 -1'),
  },
  done: { eyes: 'done' },
  fail: { eyes: 'fail' },
  idle: { eyes: 'idle' },
}

// The room around a live one, in the scene's units: the frame, a longer desk on legs, the lamp at its right end.
const FRAME = { x: -4, y: -18, w: 146, h: 118 }
const FLOOR = 88
const ROOM_DESK =
  `<rect x="2" y="71" width="138" height="7" rx="3" fill="#8A5A3B"/><rect x="2" y="71" width="138" height="2" rx="1" fill="#A36D49"/>` +
  `<rect x="8" y="78" width="4" height="14" fill="#6B4430"/><rect x="130" y="78" width="4" height="14" fill="#6B4430"/>`
// Its light falls on Claude while it is on; it stays clear of Claude's arm at the biggest size.
const LAMP_LIGHT = `<path d="M116 45L86 71h44z" fill="#F2C94C" opacity="0.12"/>`
const lamp = (isOn: boolean) =>
  `<rect x="126" y="68.5" width="12" height="2.5" rx="1.2" fill="#5B6378"/>` +
  `<path d="M132 69L128 44L120 40" stroke="#5B6378" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>` +
  `<path d="M111 42l9-7 6 5-9 7z" fill="#7C859B"/><circle cx="116" cy="44.5" r="1.8" fill="${isOn ? '#FFE9A8' : '#8B93A5'}"/>`

// room: draw it in its room, its window showing `sky`; without it, the bare desk of the small still drawings.
export const clawd = (o: {
  scale: number
  pose: Pose
  icon?: Icon
  accent: string
  isLead?: boolean
  glow?: string
  room?: boolean
  sky?: Sky
}) => {
  const scene = SCENES[o.pose]
  // A soft light behind Claude that breathes, centred on its body. 'rainbow' turns the rainbow through it.
  const cy = f(71 - 20 * o.scale)
  const rx = f(31 * o.scale)
  const ry = f(27 * o.scale)
  const halo = !o.glow
    ? ''
    : o.glow === 'rainbow'
      ? `<defs><linearGradient id="rb" gradientUnits="userSpaceOnUse" x1="${f(80 - rx)}" y1="${cy}" x2="${f(80 + rx)}" y2="${cy}">${STOPS}` +
        `<animateTransform attributeName="gradientTransform" type="rotate" from="0 80 ${cy}" to="360 80 ${cy}" dur="3s" repeatCount="indefinite"/></linearGradient>` +
        `<radialGradient id="halo"><stop offset="0.35" stop-color="#fff" stop-opacity="0.9"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>` +
        `<mask id="fade"><ellipse cx="80" cy="${cy}" rx="${rx}" ry="${ry}" fill="url(#halo)"/></mask></defs>` +
        `<ellipse cx="80" cy="${cy}" rx="${rx}" ry="${ry}" fill="url(#rb)" mask="url(#fade)"><animate attributeName="opacity" ${loop('0.55;1;0.55', '1.8s')}/></ellipse>`
      : `<defs><radialGradient id="halo"><stop offset="0.35" stop-color="${o.glow}" stop-opacity="0.85"/><stop offset="1" stop-color="${o.glow}" stop-opacity="0"/></radialGradient></defs>` +
        `<ellipse cx="80" cy="${cy}" rx="${rx}" ry="${ry}" fill="url(#halo)"><animate attributeName="opacity" ${loop('0.45;1;0.45', '1.8s')}/></ellipse>`
  const isBusy = !['wait', 'done', 'fail', 'idle'].includes(o.pose)
  const bob = isBusy ? shift('0 0;0 -1.2;0 0', '1.1s') : o.pose === 'idle' ? shift('0 0;0 0.8;0 0', '3s') : ''
  const legs = [-14, -9, 5.4, 10.4]
    .map((x, i) => `<g>${scene.legs?.[i] ?? ''}<rect x="${x}" y="-7.5" width="3.6" height="7.5" rx="1" fill="${SHADE}"/></g>`)
    .join('')
  const walk = scene.walk ?? ''
  const claude = [
    `<g>${walk}<g transform="translate(80 71) scale(${o.scale})"><g>${bob}`,
    legs,
    `<g>${scene.left ?? ''}${ARM_L}</g>`,
    `<g>${scene.right ?? ''}${ARM_R}</g>`,
    `<rect x="-17" y="-33" width="34" height="26" rx="4" fill="${BODY}" stroke="${LINE}" stroke-width="1.2"/>`,
    `<rect x="-14" y="-31" width="11" height="3" rx="1.5" fill="#fff" fill-opacity="0.28"/>`,
    `<ellipse cx="-12.5" cy="-15.5" rx="2.6" ry="1.5" fill="#F4A08A" opacity="0.75"/><ellipse cx="12.5" cy="-15.5" rx="2.6" ry="1.5" fill="#F4A08A" opacity="0.75"/>`,
    EYES[scene.eyes],
    o.isLead ? CROWN : '',
    o.pose === 'think' ? THOUGHT : '',
    `</g></g></g>`,
  ].join('')
  const laptop = [
    `<rect x="14" y="45" width="40" height="25" rx="3" fill="#CDD2DB" stroke="#9AA1AD" stroke-width="1.2"/>`,
    scene.screen?.(o.accent) ?? LOGO,
    `<rect x="10" y="68.5" width="50" height="3" rx="1.5" fill="#B3B9C5"/>`,
  ].join('')
  const pulse = isBusy ? `<animate attributeName="r" ${loop('9;10.2;9', '1.4s')}/>` : ''
  // The hourglass turns over while it waits; the z floats while it rests.
  const sway =
    o.pose === 'wait'
      ? `<animateTransform attributeName="transform" type="rotate" ${at('0 108 14;0 108 14;180 108 14', '0;0.75;1', '2s')}/>`
      : o.pose === 'idle'
        ? shift('0 0.6;0 -0.9;0 0.6', '2.4s')
        : ''
  const badge = o.icon ? `<circle cx="108" cy="14" r="9" fill="${o.accent}">${pulse}</circle><g>${sway}${ICONS[o.icon]}</g>` : ''
  const glow = walk && halo ? `<g>${walk}${halo}</g>` : halo
  const around = scene.around?.(o.scale, o.accent) ?? ''
  if (!o.room) {
    const desk = `<rect x="2" y="71" width="116" height="7" rx="3" fill="#8A5A3B"/><rect x="2" y="71" width="116" height="2" rx="1" fill="#A36D49"/>`
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 80" id="${o.pose}">${glow}${desk}${claude}${laptop}${around}${badge}</svg>`
  }
  const sky: Sky = o.sky ?? { phase: 'nuit', weather: 'clair' }
  const r = room(sky)
  const { x, y, w, h } = FRAME
  // The drawing's own size, 300 wide at most, its slot permitting, and no size from the panel: it scales to its box.
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${w} ${h}" width="300" height="${Math.round((300 * h) / w)}" id="${o.pose}">`,
    `<defs><clipPath id="cadre"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="10"/></clipPath></defs><g clip-path="url(#cadre)">`,
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${r.wall}"/><rect x="${x}" y="${FLOOR}" width="${w}" height="${y + h - FLOOR}" fill="${r.floor}"/>`,
    r.daylight ? `<path d="M4.7 19.5h34.2L70 100H30z" fill="#fff" opacity="${r.daylight}"/>` : '',
    // The window's own drawing (sky.ts), set in the top left corner.
    `<g transform="translate(-7 -21) scale(0.9)" data-moment="${sky.phase}" data-meteo="${sky.weather}">${r.window}</g>`,
    glow,
    r.isLampOn ? LAMP_LIGHT : '',
    ROOM_DESK,
    // Behind Claude: it walks in front of the lamp when it strolls to the end of the desk.
    lamp(r.isLampOn),
    claude,
    laptop,
    around,
    badge,
    `</g></svg>`,
  ].join('')
}
