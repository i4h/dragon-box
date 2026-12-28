import { defineConfig } from 'vitest/config'

export default defineConfig({
  base: '/dragon-box/',
  build: { rollupOptions: { input: ['index.html', 'trial/index.html'] } },
  test: { include: ['tests/**/*.test.ts'] },
})
