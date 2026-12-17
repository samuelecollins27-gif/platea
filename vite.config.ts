import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const BUILD = `${(process.env.GITHUB_SHA ?? 'dev').slice(0, 7)} · ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC`

export default defineConfig({
  // base './' so the built app works from any folder or sub-path (GitHub Pages, Netlify, a USB stick…)
  base: './',
  // version.json lets an open app notice a newer deploy and reload itself (main.tsx)
  plugins: [react(), { name: 'version-file', generateBundle() { this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ build: BUILD }) }) } }],
  // shown in Dati, to tell which version a phone is running
  define: { __BUILD__: JSON.stringify(BUILD) },
  worker: { format: 'es' },
})
