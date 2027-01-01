import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

/** Writes a service worker that keeps the whole app on the device, so it opens with no connection. */
const offline = (): Plugin => ({
  name: 'offline',
  apply: 'build',
  generateBundle: {
    order: 'post',
    handler(_, bundle) {
      const extra = ['manifest.webmanifest', 'icon.svg', 'icon-180.png', 'icon-192.png', 'icon-512.png']
      const files = ['./', ...Object.keys(bundle).filter((f) => f !== 'index.html'), ...extra]
      const hash = createHash('sha256').update(files.join()).update(readFileSync('index.html'))
      for (const f of extra) hash.update(readFileSync(`public/${f}`))
      const source = readFileSync('src/sw.js', 'utf8').replace('__FILES__', JSON.stringify(files)).replace('__VERSION__', hash.digest('hex').slice(0, 12))
      this.emitFile({ type: 'asset', fileName: 'sw.js', source })
    },
  },
})

// Relative base so the app works at any address, including username.github.io/repo-name/
export default defineConfig({ base: './', plugins: [react(), tailwindcss(), offline()] })
