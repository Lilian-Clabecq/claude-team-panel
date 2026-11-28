// The rainbow, for the effort that tops the scale: its colors, a gradient of them, and a word drawn in them.

export const RAINBOW = ['#FF3B30', '#FF9500', '#FFCC00', '#34C759', '#32ADE6', '#5E5CE6', '#AF52DE']

// The gradient's stops: the seven colors, then red again, so it loops without a seam.
export const STOPS = [...RAINBOW, RAINBOW[0]!]
  .map((c, i) => `<stop offset="${Math.round((i / RAINBOW.length) * 1000) / 1000}" stop-color="${c}"/>`)
  .join('')

// A word the rainbow runs through, in an SVG of its own: a Text takes a single color.
// The size is the font's, the width an estimate for a bold sans-serif.
export const rainbowWord = (word: string, size = 13) => {
  const width = Math.ceil(word.length * size * 0.75)
  const height = Math.ceil(size * 1.4)
  const source =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}"><defs>` +
    `<linearGradient id="rb" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="${width}" y2="0" spreadMethod="repeat">${STOPS}` +
    `<animateTransform attributeName="gradientTransform" type="translate" from="0 0" to="${width} 0" dur="2.5s" repeatCount="indefinite"/></linearGradient></defs>` +
    `<text x="0" y="${size}" font-family="system-ui, -apple-system, 'Segoe UI', sans-serif" font-size="${size}" font-weight="700" fill="url(#rb)">${word}</text></svg>`
  return { source, width, height }
}
