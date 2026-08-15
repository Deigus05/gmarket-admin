import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const localBackend = 'http://127.0.0.1:3001'

const apiProxy = {
  '/api': { target: localBackend, changeOrigin: true },
  '/socket.io': { target: localBackend, ws: true, changeOrigin: true },
}

export default defineConfig({
  // './' permite servir o build dentro do Capacitor (APK) e no Vercel.
  base: './',
  plugins: [react()],
  server: {
    proxy: apiProxy,
  },
  preview: {
    proxy: apiProxy,
  },
})
