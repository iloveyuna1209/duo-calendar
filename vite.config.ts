import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  resolve: {
    preserveSymlinks: true,
  },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: [
        'favicon.png',
        'apple-touch-icon.png',
        'icons/icon-192.png',
        'icons/icon-512.png',
        'images/default-vignette.png',
        'images/demo-bear.svg',
        'images/demo-rabbit.svg',
        'fonts/HandwrittenTC-Regular.ttf',
      ],
      manifest: {
        name: '雙人互動年曆 · DuoCalendar',
        short_name: '雙人年曆',
        description: '手繪風雙人互動年曆 — 每日專屬 AI 劇情插畫、手寫語錄、雙人即時狀態與手繪便利貼。',
        theme_color: '#F6F3EC',
        background_color: '#F6F3EC',
        display: 'standalone',
        orientation: 'portrait',
        scope: '/',
        start_url: '/',
        lang: 'zh-Hant-TW',
        icons: [
          {
            src: '/icons/icon-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/icons/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,json,woff2}'],
        // Cache the 5.3MB HandwrittenTC font on first load via runtime CacheFirst
        // so initial SW install stays snappy on iOS Safari while keeping offline font support.
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        runtimeCaching: [
          {
            urlPattern: /\/fonts\/.*\.(?:ttf|woff2|otf)$/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'duo-fonts-v1',
              expiration: {
                maxEntries: 5,
                maxAgeSeconds: 60 * 60 * 24 * 365,
              },
            },
          },
          {
            urlPattern: /^https:\/\/.*\.supabase\.co\/storage\/v1\/object\/sign\/.*/i,
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'duo-supabase-images-v1',
              expiration: {
                maxEntries: 60,
                maxAgeSeconds: 60 * 60 * 24 * 7,
              },
            },
          },
        ],
      },
    }),
  ],
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
