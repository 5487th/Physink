import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { host: '127.0.0.1', strictPort: true },
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'react', test: /node_modules[\\/](?:react|react-dom|scheduler)[\\/]/ },
            { name: 'planar', test: /node_modules[\\/](?:planck|poly-decomp)[\\/]/ },
            { name: 'validation', test: /node_modules[\\/]zod[\\/]/ },
            { name: 'typesetting', test: /node_modules[\\/]katex[\\/]/ },
          ],
        },
      },
    },
  },
})
