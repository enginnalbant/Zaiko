import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  clearScreen: false,
  server: {
    port: 5174,
    strictPort: true,
    host: '0.0.0.0',
    fs: { allow: ['../..'] },
    proxy: {
      '/v1': {
        target: 'http://127.0.0.1:8787',
        changeOrigin: true
      }
    }
  }
});
