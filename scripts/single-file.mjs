// Packs the built app into one HTML file that opens with a double-click, for trying it on a computer.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
const dir = new URL('../dist/', import.meta.url)
const read = (f, enc) => readFileSync(new URL(f, dir), enc)
const assets = readdirSync(new URL('assets/', dir))
let css = read('assets/' + assets.find((f) => f.endsWith('.css')), 'utf8')
css = css.replace(/url\(["']?(?:\.\/|\/assets\/)?([\w.-]+\.(woff2?))["']?\)/g, (_, f, ext) =>
  `url(data:font/${ext};base64,${read('assets/' + f, 'base64')})`)
const js = read('assets/' + assets.find((f) => f.endsWith('.js')), 'utf8').replaceAll('</script', '<\\/script')
const html = read('index.html', 'utf8')
  .replace(/<script type="module".*?<\/script>/s, '').replace(/<link rel="(stylesheet|manifest|apple-touch-icon|icon)".*?>/gs, '')
  .replace('</head>', () => `<style>${css}</style></head>`)
  .replace('</body>', () => `<script type="module">${js}</script></body>`)
writeFileSync(new URL('gamify-life.html', dir), html)
