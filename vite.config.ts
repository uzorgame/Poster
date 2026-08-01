import { defineConfig } from 'vite'

export default defineConfig({
  // Relative paths so the built site works from a GitHub Pages project subpath.
  base: './',
  server: { port: 5180, strictPort: true },
  build: { outDir: 'dist', target: 'es2022' },
})
