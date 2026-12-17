import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// base './' so the built app works from any folder or sub-path (GitHub Pages, Netlify, a USB stick…)
export default defineConfig({
  base: './',
  plugins: [react()],
  worker: { format: 'es' },
})
