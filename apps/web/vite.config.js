import { fileURLToPath } from 'node:url'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'
import { makeAskApi, makeSearchApi } from '../../server/search-api.js'
import { installPreview } from '../../server/metadata.js'

function installSearch(server) {
  const { mode, envDir } = server.config
  const config = loadEnv(mode, envDir, ['VITE_SUPABASE_', 'AI_EMBED_'])
  server.middlewares.use('/api/ask', makeAskApi(config))
  server.middlewares.use('/api/search', makeSearchApi(config))
}

export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  envDir: fileURLToPath(new URL('../..', import.meta.url)),
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [{ name: 'supabase', test: /node_modules\/@supabase\// }],
        },
      },
    },
  },
  plugins: [
    react(), tailwind(),
    { name: 'laterbox-search', configureServer: installSearch, configurePreviewServer: installSearch },
    { name: 'laterbox-preview', configureServer: installPreview, configurePreviewServer: installPreview },
  ],
})
