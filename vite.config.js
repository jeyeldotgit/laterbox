import { fileURLToPath } from 'node:url'
import { mergeConfig } from 'vite'
import webConfig from './apps/web/vite.config.js'

// Keep the root deployment output until the Vercel adapter switches to the web workspace.
export default mergeConfig(webConfig, {
  build: {
    outDir: fileURLToPath(new URL('./dist', import.meta.url)),
    emptyOutDir: true,
  },
})
