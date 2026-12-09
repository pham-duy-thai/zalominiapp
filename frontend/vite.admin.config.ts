import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('.', import.meta.url));
export default defineConfig(({ mode }) => ({
  root,
  base: './',
  plugins: [react()],
  server: {
    host: '127.0.0.1',
    port: 3002,
    strictPort: true,
    open: false,
    proxy: {
      '/api': {
        target: loadEnv(mode, root, '').API_PROXY_TARGET || 'http://127.0.0.1:3000',
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: 'admin-dist',
    rollupOptions: { input: fileURLToPath(new URL('./admin.html', import.meta.url)) },
  },
}));
