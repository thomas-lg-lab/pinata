import { defineConfig } from 'vite'
import { svelte } from '@sveltejs/vite-plugin-svelte'

export default defineConfig({
  plugins: [svelte()],
  build: {
    outDir: '../pb/pb_public',
    emptyOutDir: true,
    // The site ships these packages' code to every browser, and their licences ask for their notices to go with it.
    license: { fileName: 'third-party-licenses.txt' },
  },
  server: {
    proxy: {
      '/api': 'http://127.0.0.1:8090',
    },
  },
})
