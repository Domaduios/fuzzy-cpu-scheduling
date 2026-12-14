import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
// In dev, `/api/nexus/*` is proxied to the local FastAPI backend (server-side AI provider layer).
export default defineConfig({
  plugins: [react()],
  server: { port: 5173, host: '127.0.0.1', proxy: { '/api/nexus': { target: 'http://127.0.0.1:8000', changeOrigin: false } } },
})
