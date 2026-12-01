import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// base './' : fonctionne sur GitHub Pages (https://compte.github.io/depot/)
export default defineConfig({
  plugins: [react()],
  base: './',
})
