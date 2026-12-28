import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  base: '/dragon-box/',
  build: { rollupOptions: { input: ['index.html', 'trial/index.html'] } },
  plugins: [
    VitePWA({
      // A new version waits until the app has been closed, so it never changes while the box is open.
      registerType: 'prompt',
      injectRegister: 'script-defer',
      includeAssets: ['apple-touch-icon.png'],
      workbox: { globPatterns: ['**/*.{html,js,css,png}'], navigateFallback: null },
      manifest: {
        name: 'Dragon Box',
        short_name: 'Dragon Box',
        lang: 'en',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#090b16',
        theme_color: '#090b16',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  test: { include: ['tests/**/*.test.ts'] },
})
