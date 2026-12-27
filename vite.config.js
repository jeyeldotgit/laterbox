import { fileURLToPath } from 'node:url'
import { defineConfig, mergeConfig } from 'vite'
import webConfig from './apps/web/vite.config.js'

// Keep the root deployment output until the Vercel adapter switches to the web workspace.
export default defineConfig(env => mergeConfig(webConfig(env), {
  build: {
    outDir: fileURLToPath(new URL('./dist', import.meta.url)),
    emptyOutDir: true,
  },
}))
