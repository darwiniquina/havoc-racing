import { defineConfig } from 'vite'

export default defineConfig({
  base: './',
  build: {
    target: 'es2022',
    assetsInlineLimit: 20_000_000,
    rollupOptions: { output: { format: 'iife', inlineDynamicImports: true, entryFileNames: 'game.js' } },
    chunkSizeWarningLimit: 6000,
  },
})
