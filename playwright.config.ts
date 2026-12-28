import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 90_000,
  use: { baseURL: 'http://localhost:4179', viewport: { width: 360, height: 740 } },
  webServer: {
    command: 'npx vite build --mode test --outDir dist-test && npx vite preview --outDir dist-test --port 4179 --strictPort',
    url: 'http://localhost:4179/dragon-box/trial/',
  },
})
