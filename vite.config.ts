import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// BASE_PATH settes av GitHub Pages-workflowen (f.eks. /Bryggekongen-/).
const base = process.env.BASE_PATH ?? '/';

export default defineConfig({
  define: { __BUILD__: JSON.stringify((process.env.GITHUB_SHA ?? 'lokal').slice(0, 7)) },
  base,
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'Bryggekongen',
        short_name: 'Bryggekongen',
        description: 'Bryggebok for allkornbrygging',
        lang: 'nb',
        theme_color: '#24190F',
        background_color: '#F7F3EC',
        display: 'standalone',
        orientation: 'portrait',
        start_url: base,
        scope: base,
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ]
      },
      workbox: { skipWaiting: true, clientsClaim: true, cleanupOutdatedCaches: true, navigateFallback: 'index.html', globPatterns: ['**/*.{js,css,html,svg,png,woff2}'] }
    })
  ],
  test: { environment: 'node' }
});
