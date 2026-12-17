import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// base './' so the built app works from any folder or sub-path (GitHub Pages, Netlify, a USB stick…)
export default defineConfig({
  base: './',
  plugins: [react()],
  // shown in Dati, to tell which version a phone is running
  define: { __BUILD__: JSON.stringify(`${(process.env.GITHUB_SHA ?? 'dev').slice(0, 7)} · ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC`) },
  worker: { format: 'es' },
})
