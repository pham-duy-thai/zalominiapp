import { defineConfig } from 'vitest/config';
export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    setupFiles: ['./tests/setup.ts'],
    fileParallelism: false,
    testTimeout: 30000,
    hookTimeout: 60000,
    exclude: [
      'node_modules/**',
      'dist/**',
      ...(process.env.RUN_INTEGRATION === 'true' ? [] : ['tests/integration/**']),
    ],
  },
});
