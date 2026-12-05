import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true,
      },
      '/uploads': {
        target: 'http://localhost:3000',
        changeOrigin: true,
      },
      '/images': {
        target: 'http://localhost:3000',
        changeOrigin: true,
      },
      '/css': {
        target: 'http://localhost:3000',
        changeOrigin: true,
      },
      '/Ho_So_Mau_Tu_Lieu': {
        target: 'http://localhost:3000',
        changeOrigin: true,
      }
    }
  }
})
