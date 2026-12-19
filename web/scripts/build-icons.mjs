// Renders the install icons from the brain vector of the Android launcher icon
// (androidApp/src/main/res/drawable/ic_launcher_foreground.xml): teal brain on paper.
// Run by hand with `node scripts/build-icons.mjs` and commit the output; the site build does not run it.
import { Resvg } from '@resvg/resvg-js'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const TEAL = '#1F7A74'
const PAPER = '#F7F1E3'
const BRAIN =
  'M28,58 C21,50 24,38 34,36 C37,28 48,25 54,30 C60,25 72,27 75,36 C85,38 87,50 82,57 C86,65 78,71 70,68 C67,73 60,75 56,71 L56,80 L47,80 L47,70 C40,72 32,68 34,62 C31,62 29,60 28,58 Z'
const FOLDS = ['M54,30 C49,40 57,46 52,55', 'M34,36 C41,42 38,50 45,54', 'M75,36 C67,42 72,50 65,57', 'M82,57 C75,56 72,61 65,61']

/** [view] is the square of the 108 x 108 vector shown; [radius] rounds the paper corners (in view units). */
function svg(view, radius = 0) {
  const [x, y, size] = view
  const folds = FOLDS.map((d) => `<path d="${d}" fill="none" stroke="${PAPER}" stroke-width="3.5" stroke-linecap="round"/>`).join('')
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${size} ${size}" width="512" height="512">` +
    `<rect x="${x}" y="${y}" width="${size}" height="${size}" rx="${radius}" fill="${PAPER}"/>` +
    `<path d="${BRAIN}" fill="${TEAL}"/>${folds}</svg>\n`
  )
}

const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'icons')
mkdirSync(out, { recursive: true })

const PLAIN = [15, 13, 80] // brain fills about 80% of the width
const MASKABLE = [5, 3, 100] // brain stays inside the 80% safe circle

function png(name, markup, size) {
  const data = new Resvg(markup, { fitTo: { mode: 'width', value: size } }).render().asPng()
  writeFileSync(join(out, name), data)
}

png('apple-touch-icon-180.png', svg(PLAIN), 180)
png('icon-192.png', svg(PLAIN), 192)
png('icon-512.png', svg(PLAIN), 512)
png('icon-maskable-512.png', svg(MASKABLE), 512)
writeFileSync(join(out, 'favicon.svg'), svg(PLAIN, 14))
