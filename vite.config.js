import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'
import { installPreview } from './server/metadata.js'

export default defineConfig({
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [{name: 'supabase', test: /node_modules\/@supabase\//}],
        },
      },
    },
  },
  plugins: [
    react(), tailwind(),
    { name:'laterbox-preview', configureServer:installPreview, configurePreviewServer:installPreview }
  ]
})
