import { fileURLToPath, URL } from 'node:url'

import { defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'
import vueDevTools from 'vite-plugin-vue-devtools'

/** Minimum coverage (%) for every metric. CI sets COVERAGE_MIN; keep both at the same value. */
const MIN_COVERAGE = Number(process.env.COVERAGE_MIN ?? 90)

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    vue(),
    vueDevTools(),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  test: {
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,vue}', 'server/**/*.ts'],
      exclude: ['src/main.ts', 'src/**/__tests__/**', 'server/__tests__/**', 'server/start.ts', 'src/**/*.d.ts'],
      reporter: ['text', 'html', 'lcov', 'json-summary'],
      reportsDirectory: 'coverage',
      thresholds: { statements: MIN_COVERAGE, branches: MIN_COVERAGE, functions: MIN_COVERAGE, lines: MIN_COVERAGE },
    },
  },
})
