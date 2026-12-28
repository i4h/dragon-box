import { defineConfig } from 'vitest/config'

export default defineConfig({
  base: '/dragon-box/',
  test: { include: ['tests/*.test.ts'] },
})
