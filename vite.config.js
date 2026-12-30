import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Locally Vite forwards API requests. On EC2, Nginx will handle the same paths.
const api = 'http://127.0.0.1:8000'

export default defineConfig({
  plugins: [react()],
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    proxy: { '/api': api, '/health': api },
  },
})
