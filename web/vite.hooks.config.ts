import { defineConfig } from 'vite'

// The server's texts, as one CommonJS file PocketBase's hooks can `require`; git ignores the output.
export default defineConfig({
  publicDir: false,
  build: {
    outDir: '../pb/pb_hooks/lib',
    emptyOutDir: false,
    minify: false,
    target: 'es2017',
    lib: { entry: 'src/i18n/server.ts', formats: ['cjs'], fileName: () => 'i18n.js' },
    rollupOptions: { output: { banner: '// Generated from web/src/i18n by `npm run build` (vite.hooks.config.ts). Do not edit.' } },
  },
})
