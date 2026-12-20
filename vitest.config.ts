import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    exclude: ['node_modules/**', 'dist/**', 'e2e/**'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json-summary'],
      include: ['src/lib/**/*.ts', 'src/utils/**/*.ts'],
      exclude: ['**/*.test.ts', '**/*.d.ts', 'src/lib/useTruth.ts'],
      thresholds: {
        lines: 80,
      },
    },
  },
});
