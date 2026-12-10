import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: '/k4-psicology/',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: [
        'brand/pwa-192.png',
        'brand/pwa-512.png',
        'brand/isotipo-128.png',
        'brand/app-icon-principal.jpg',
      ],
      manifest: {
        name: 'K4 Psychology — Pedagogía Psicoexpresiva Humanista',
        short_name: 'K4 Psychology',
        description:
          'Plataforma local-first de acompañamiento psicoexpresivo humanista, registro de expresantes y biblioteca de recursos de K4 Code Studio.',
        theme_color: '#29272D',
        background_color: '#F5F0E8',
        display: 'standalone',
        orientation: 'any',
        start_url: '/k4-psicology/',
        scope: '/k4-psicology/',
        icons: [
          {
            src: 'brand/pwa-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any maskable',
          },
          {
            src: 'brand/pwa-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable',
          },
        ],
      },
      workbox: {
        cleanupOutdatedCaches: true,
        skipWaiting: true,
        clientsClaim: true,
        globPatterns: ['**/*.{js,css,html,ico,png,jpg,mp4,svg,woff2,mjs}'],
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
      },
    }),
  ],
});
