// The window behind each desk: the light of the hour where the PC is and the weather outside, drawn and never written.

export type Phase = 'nuit' | 'bleue' | 'lever' | 'jour' | 'coucher'
export type Weather = 'clair' | 'nuages' | 'brouillard' | 'pluie' | 'neige' | 'orage'
export type Sky = { phase: Phase; weather: Weather }

// Paris: used until the PC's town is found from its IP address (register.tsx, locate).
export const LAT = 48.86
export const LON = 2.35

const MIN = 60_000
const DAY = 86_400_000
const rad = (d: number) => (d * Math.PI) / 180

// NOAA's solar position formulas: when the sun crosses `zenith` on the UTC day of `t`,
// 90.833° at sunrise and sunset, 96° at the start and end of civil twilight (dark enough for the lamps).
export const sunTimes = (t: number, zenith: number, lat = LAT, lon = LON) => {
  const d = new Date(t)
  const midnight = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())
  const g = ((2 * Math.PI) / 365) * Math.round((midnight - Date.UTC(d.getUTCFullYear(), 0, 1)) / DAY)
  const eq =
    229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g))
  const decl =
    0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) +
    0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g)
  const cos = Math.cos(rad(zenith)) / (Math.cos(rad(lat)) * Math.cos(decl)) - Math.tan(rad(lat)) * Math.tan(decl)
  // Clamped: where the sun does not cross it that day, it stays up or down.
  const ha = (Math.acos(Math.max(-1, Math.min(1, cos))) * 180) / Math.PI
  return { rise: midnight + (720 - 4 * (lon + ha) - eq) * MIN, set: midnight + (720 - 4 * (lon - ha) - eq) * MIN }
}

// The light at `t`: night, the blue hour on either side of it, sunrise, day, sunset.
export const phaseAt = (t: number, lat = LAT, lon = LON): Phase => {
  const sun = sunTimes(t, 90.833, lat, lon)
  const civil = sunTimes(t, 96, lat, lon)
  if (t < civil.rise || t >= civil.set) return 'nuit'
  if (t < sun.rise - 10 * MIN) return 'bleue'
  if (t < sun.rise + 45 * MIN) return 'lever'
  if (t < sun.set - 45 * MIN) return 'jour'
  if (t < sun.set + 10 * MIN) return 'coucher'
  return 'bleue'
}

// Open-Meteo's weather code (the WMO's) as the window shows it.
export const weatherOf = (code?: number): Weather =>
  code === undefined
    ? 'clair'
    : code >= 95
      ? 'orage'
      : (code >= 71 && code <= 77) || code === 85 || code === 86
        ? 'neige'
        : code >= 51
          ? 'pluie'
          : code === 45 || code === 48
            ? 'brouillard'
            : code >= 2
              ? 'nuages'
              : 'clair'

type Look = {
  sky: [string, string]
  city: string
  // The city's windows: lit, or by day the sky in them.
  lights: string
  lit: number
  wall: string
  floor: string
  frame: string
  sun?: [x: number, y: number, r: number, color: string]
  moon?: boolean
  stars?: number
  isLampOn: boolean
  // The patch of daylight the window throws on the floor.
  daylight?: number
}

const YELLOW = '#F2C94C'
const LOOKS: Record<Phase, Look> = {
  lever: { sky: ['#8FB3E6', '#F6B58C'], sun: [21, 40, 5, '#FFD27A'], city: '#4A4466', lights: YELLOW, lit: 2, wall: '#2B2C42', floor: '#33344C', frame: '#3B4260', isLampOn: false, daylight: 0.04 },
  jour: { sky: ['#7FBDF0', '#B5DBF7'], sun: [42, 21, 4.5, '#FFE27A'], city: '#8A9DB8', lights: '#B9CCE0', lit: 7, wall: '#364056', floor: '#3F4A61', frame: '#4C5672', isLampOn: false, daylight: 0.09 },
  coucher: { sky: ['#E97F6E', '#FFC77A'], sun: [44, 41, 5.5, '#FFE08A'], city: '#5A3753', lights: YELLOW, lit: 4, wall: '#36293C', floor: '#3F3046', frame: '#4A3A52', isLampOn: true },
  bleue: { sky: ['#1F2C5C', '#7B5D90'], stars: 3, city: '#272B50', lights: YELLOW, lit: 6, wall: '#1E2440', floor: '#262D4A', frame: '#313A5C', isLampOn: true },
  nuit: { sky: ['#0E1626', '#101A2E'], moon: true, stars: 6, city: '#1A2540', lights: YELLOW, lit: 5, wall: '#1B2131', floor: '#232A3C', frame: '#2C3550', isLampOn: true },
}
// A covered sky, by the light left behind it.
const GREY: Record<Phase, [string, string]> = {
  jour: ['#7D899C', '#9AA5B6'],
  lever: ['#8A7F8F', '#AE9A98'],
  coucher: ['#8A7F8F', '#AE9A98'],
  bleue: ['#2A3150', '#46466A'],
  nuit: ['#131A28', '#1C2436'],
}

// The window's own space: its frame from (10, 10) to (54, 48), its glass from (13, 13) to (51, 45).
const CITY = 'M13 45V37h5v-4h5v6h4v-9h6v11h5v-6h5v4h3V45z'
const ROOFS = [[13, 18, 37], [18, 23, 33], [23, 27, 39], [27, 33, 30], [33, 38, 41], [38, 43, 35], [43, 46, 39]]
const WINDOWS = [[15, 39], [20, 36], [29, 33], [30, 38], [40, 37], [35, 42.5], [24, 41.5]]
const STARS = [[20, 19, 0.9], [27, 24, 0.7], [16, 16, 0.6], [37, 16, 0.7], [48, 27, 0.6], [24, 15, 0.5]]
const FLAKES = [[16, 18], [22, 25], [28, 16], [33, 22], [40, 27], [46, 17], [19, 31], [44, 31], [30, 28], [36, 14], [25, 33], [49, 23], [14, 26], [38, 20]]

const loop = (values: string, dur: string) => `values="${values}" dur="${dur}" repeatCount="indefinite"`
const drift = (values: string, dur: string) => `<animateTransform attributeName="transform" type="translate" ${loop(values, dur)}/>`
const cloud = ([x, y]: number[], c: string) =>
  `<g fill="${c}"><circle cx="${x}" cy="${y}" r="3.5"/><circle cx="${x! + 4}" cy="${y! - 1.5}" r="4.5"/><circle cx="${x! + 8.5}" cy="${y}" r="3.5"/><rect x="${x}" y="${y}" width="8.5" height="3.5"/></g>`
// Streaks laid out once over the glass and above it, falling on a loop: the glass only shows them passing.
const rain = (c: string) =>
  `<g>${drift('0 -6;0 6', '0.45s')}` +
  Array.from({ length: 26 }, (_, i) => `<path d="M${14 + ((i * 5.3) % 40)} ${7 + ((i * 7.7) % 38)}l-1.6 5" stroke="${c}" stroke-width="0.7" stroke-linecap="round"/>`).join('') +
  `</g>`

// The window as the sky stands, and the room's colors with it: the walls, the floor, the desk lamp, the daylight on the floor.
export const room = (s: Sky) => {
  const look = LOOKS[s.phase]
  const isDark = s.phase === 'nuit' || s.phase === 'bleue'
  const isCovered = s.weather !== 'clair' && s.weather !== 'nuages'
  const sky =
    s.weather === 'orage'
      ? isDark ? ['#131A28', '#232C40'] : ['#4A5568', '#66728A']
      : s.weather === 'brouillard'
        ? isDark ? ['#1E2534', '#2A3243'] : ['#A9B4C2', '#C3CBD6']
        : isCovered ? GREY[s.phase] : look.sky
  const parts = [`<rect x="13" y="13" width="38" height="32" fill="url(#ciel)"/>`]
  if (!isCovered) {
    const stars = STARS.slice(0, s.weather === 'nuages' ? Math.min(2, look.stars ?? 0) : (look.stars ?? 0))
    parts.push(
      stars
        .map(([x, y, r], i) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#F2E8C9">${i === 0 ? `<animate attributeName="opacity" ${loop('1;0.2;1', '2.6s')}/>` : ''}</circle>`)
        .join(''),
    )
    if (look.moon) parts.push(`<circle cx="43" cy="21" r="5" fill="#F2E8C9"/><circle cx="46" cy="19" r="4.4" fill="${look.sky[0]}"/>`)
    if (look.sun) {
      const [x, y, r, c] = look.sun
      parts.push(`<circle cx="${x}" cy="${y}" r="${r + 3}" fill="${c}" opacity="0.3"/><circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`)
    }
  }
  if (s.weather !== 'clair' && s.weather !== 'brouillard') {
    const [a, b] =
      isDark || s.weather === 'orage'
        ? ['#2E3750', '#283048']
        : isCovered
          ? ['#C4CBD6', '#B3BBC8']
          : s.phase === 'jour'
            ? ['#F4F7FB', '#E9EEF5']
            : ['#F6E3DA', '#F1D5C9']
    parts.push(`<g>${drift('0 0;2.5 0;0 0', '14s')}${cloud([15, 18], a)}${cloud([34, 15], b)}</g>`)
  }
  if (s.weather === 'orage')
    parts.push(
      `<g opacity="0"><animate attributeName="opacity" values="0;0;1;0;1;0;0" keyTimes="0;0.6;0.62;0.65;0.68;0.72;1" dur="6s" repeatCount="indefinite"/>` +
        `<rect x="13" y="13" width="38" height="32" fill="#fff" opacity="0.15"/><path d="M36 13l-5 11h4l-5 11 10-14h-4l4-8z" fill="#FFF3B0"/></g>`,
    )
  parts.push(`<path d="${CITY}" fill="${look.city}"/>`)
  const lights = isCovered ? YELLOW : look.lights
  parts.push(WINDOWS.slice(0, look.lit).map(([x, y]) => `<rect x="${x}" y="${y}" width="1.5" height="1.5" fill="${lights}" opacity="0.9"/>`).join(''))
  if (s.weather === 'neige')
    parts.push(
      ROOFS.map(([a, b, top]) => `<rect x="${a}" y="${top! - 1}" width="${b! - a!}" height="1.3" fill="#F4F7FB"/>`).join('') +
        `<g>${drift('0 -3;-1 3', '3s')}${FLAKES.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="0.8" fill="#fff"/>`).join('')}</g>` +
        `<rect x="13" y="43.6" width="38" height="1.4" fill="#F4F7FB"/>`,
    )
  if (s.weather === 'pluie' || s.weather === 'orage') parts.push(rain(isDark || s.weather === 'orage' ? '#9FB2CF' : '#E2EAF4'))
  if (s.weather === 'brouillard')
    parts.push([29, 35, 40].map(y => `<rect x="13" y="${y}" width="38" height="3" fill="${isDark ? '#5A6378' : '#E4E9F0'}" opacity="0.45"/>`).join(''))
  const window =
    `<defs><linearGradient id="ciel" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${sky[0]}"/><stop offset="1" stop-color="${sky[1]}"/></linearGradient>` +
    `<clipPath id="vitre"><rect x="13" y="13" width="38" height="32" rx="1"/></clipPath></defs>` +
    `<rect x="10" y="10" width="44" height="38" rx="3" fill="${look.frame}"/>` +
    `<g clip-path="url(#vitre)">${parts.join('')}</g>` +
    `<path d="M32 13v32M13 29h38" stroke="${look.frame}" stroke-width="2.5"/>`
  return {
    window,
    wall: look.wall,
    floor: look.floor,
    // The lamp comes on in the evening, at night, and under a covered sky.
    isLampOn: look.isLampOn || isCovered,
    daylight: isCovered ? 0 : (look.daylight ?? 0),
  }
}
