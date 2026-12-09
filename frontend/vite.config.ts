import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import zaloMiniApp from 'zmp-vite-plugin';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const projectRoot = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, projectRoot, '');
  return {
    root: projectRoot,
    envDir: projectRoot,
    // Zalo Extension and Vite CLI can run/restart in separate processes on Windows.
    // Give each server a fresh cache rather than deleting deps held by another process.
    cacheDir: fileURLToPath(
      new URL(`./.local/vite/${process.pid}-${randomUUID()}/`, import.meta.url),
    ),
    base: './',
    define:
      mode === 'web'
        ? { 'import.meta.env.VITE_API_BASE_URL': JSON.stringify('/api/v1') }
        : undefined,
    plugins: [zaloMiniApp(), react()],
    server: {
      port: 3001,
      strictPort: true,
      // On Windows, editor/formatter writes can briefly leave a TSX file empty.
      // Wait for the completed write before invalidating the module graph.
      watch: { awaitWriteFinish: { stabilityThreshold: 350, pollInterval: 100 } },
      proxy: {
        '/api': { target: env.API_PROXY_TARGET || 'http://127.0.0.1:3000', changeOrigin: true },
      },
    },
    build: { outDir: 'dist', emptyOutDir: true, assetsInlineLimit: 0, target: 'es2020' },
  };
});
