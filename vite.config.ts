import { defineConfig } from 'vite'

// `vite build` makes the single offline file. `--mode site` keeps assets separate for the website.
export default defineConfig(({ mode }) => {
  const site = mode === 'site'
  return {
    base: './',
    define: { __STANDALONE__: JSON.stringify(mode === 'production') },
    build: {
      target: 'es2022',
      outDir: site ? 'site' : 'dist',
      assetsInlineLimit: site ? 0 : 20_000_000,
      rollupOptions: {
        output: {
          format: 'iife',
          inlineDynamicImports: true,
          entryFileNames: site ? 'game-[hash].js' : 'game.js',
        },
      },
      chunkSizeWarningLimit: 6000,
    },
  }
})
