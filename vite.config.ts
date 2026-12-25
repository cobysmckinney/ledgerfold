import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { viteSingleFile } from 'vite-plugin-singlefile'

export default defineConfig({
  base: './',
  plugins: [react(), viteSingleFile()],
  build: {
    outDir: 'docs',
    modulePreload: false,
    target: 'es2022',
    assetsInlineLimit: 1_000_000,
  },
})
