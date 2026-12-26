import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

const BUILD = `${(process.env.GITHUB_SHA ?? 'dev').slice(0, 7)} · ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC`

/** version.json lets an open app notice a newer deploy and reload itself (main.tsx) */
const versionFile: Plugin = {
  name: 'version-file',
  generateBundle() { this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ build: BUILD }) }) },
}

/** sw.js keeps every file of this build on the device, so the app opens offline (scripts/sw-template.js); the stock photos of cinemas and the seating plans of the long lists (it-, lo-) are kept once seen */
const offline: Plugin = {
  name: 'offline',
  enforce: 'post',
  generateBundle(_, bundle) {
    const built = Object.keys(bundle).filter((f) => /^assets\//.test(f) && !/\.(map|webp)$|\/(it|lo)-[^/]*\.json$/.test(f))
    const files = ['./', 'privacy.html', ...built, ...readdirSync('public')].sort()
    const version = createHash('sha256').update(BUILD + files.join()).digest('hex').slice(0, 10)
    const source = readFileSync('scripts/sw-template.js', 'utf8').replace('__VERSION__', version).replace('__FILES__', JSON.stringify(files))
    this.emitFile({ type: 'asset', fileName: 'sw.js', source })
  },
}

export default defineConfig({
  // base './' so the built app works from any folder or sub-path (GitHub Pages, Netlify, a USB stick…)
  base: './',
  plugins: [react(), versionFile, offline],
  // shown in Dati, to tell which version a phone is running
  define: { __BUILD__: JSON.stringify(BUILD) },
  worker: { format: 'es' },
  // seating plans stay files of their own, however small (src/lib/plans.ts)
  // privacy.html is a page of its own, with an address that can be given to anyone
  build: { rolldownOptions: { input: ['index.html', 'privacy.html'] }, assetsInlineLimit: (file) => (file.includes('/seatmaps/') ? false : undefined) },
})
