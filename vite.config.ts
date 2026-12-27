import { defineConfig } from 'vitest/config';

// Relativni base: isti build radi na korijenu domene i na podputanji.
export default defineConfig({
  base: './',
  build: { outDir: 'dist', chunkSizeWarningLimit: 1500, target: 'es2022' },
  test: { include: ['src/tests/**/*.test.ts'], testTimeout: 180000 },
});
