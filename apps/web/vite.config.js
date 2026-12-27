import { fileURLToPath } from 'node:url'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'

const envDir = fileURLToPath(new URL('../..', import.meta.url))

export default defineConfig(({ mode }) => {
  const { LATERBOX_API_ORIGIN } = loadEnv(mode, envDir, 'LATERBOX_API_ORIGIN')
  const target = LATERBOX_API_ORIGIN?.trim() || 'http://127.0.0.1:8788'
  const proxy = { '^/api/(?:ask|search|preview)(?:\\?|$)': { target, changeOrigin: true } }

  return {
    root: fileURLToPath(new URL('.', import.meta.url)),
    envDir,
    server: { proxy },
    preview: { proxy },
    build: {
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [{ name: 'supabase', test: /node_modules\/@supabase\// }],
          },
        },
      },
    },
    plugins: [react(), tailwind()],
  }
})
