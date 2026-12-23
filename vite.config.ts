import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: './',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'Wayfarer Atlas 行者图志',
        short_name: '行者图志',
        description: '全球智能旅行地图、攻略规划与真实足迹存档 PWA',
        theme_color: '#1B3B4B',
        background_color: '#F7F3EB',
        display: 'standalone',
        orientation: 'any',
        start_url: './',
        scope: './',
        icons: [
          {
            src: 'icon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        runtimeCaching: [
          {
            // 覆盖所有内置地图底图源（高德、Esri、OSM、Carto），与离线地图下载器共用缓存名
            urlPattern:
              /^https:\/\/(webrd0[1-4]\.is\.autonavi\.com|webst0[1-4]\.is\.autonavi\.com|tile\.openstreetmap\.org|server\.arcgisonline\.com|[a-d]\.basemaps\.cartocdn\.com)\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'wayfarer-map-tiles-v3',
              cacheableResponse: {
                statuses: [0, 200],
              },
              expiration: {
                maxEntries: 3500,
                maxAgeSeconds: 60 * 60 * 24 * 60,
              },
            },
          },
          {
            // 实时汇率离线缓存
            urlPattern: /^https:\/\/(open\.er-api\.com|api\.frankfurter\.app)\/.*/i,
            handler: 'NetworkFirst',
            options: {
              cacheName: 'wayfarer-fx-rates-v3',
              networkTimeoutSeconds: 4,
              cacheableResponse: { statuses: [0, 200] },
              expiration: {
                maxEntries: 20,
                maxAgeSeconds: 60 * 60 * 24 * 14,
              },
            },
          },
          {
            // Open-Meteo 天气预报离线缓存
            urlPattern: /^https:\/\/api\.open-meteo\.com\/.*/i,
            handler: 'NetworkFirst',
            options: {
              cacheName: 'wayfarer-weather-v3',
              networkTimeoutSeconds: 4,
              cacheableResponse: { statuses: [0, 200] },
              expiration: {
                maxEntries: 60,
                maxAgeSeconds: 60 * 60 * 24 * 3,
              },
            },
          },
          {
            // Wikipedia / Wikimedia 地标图文离线缓存
            urlPattern: /^https:\/\/([a-z]{2}\.wikipedia\.org\/api\/rest_v1|upload\.wikimedia\.org)\/.*/i,
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'wayfarer-wiki-media-v3',
              cacheableResponse: { statuses: [0, 200] },
              expiration: {
                maxEntries: 200,
                maxAgeSeconds: 60 * 60 * 24 * 30,
              },
            },
          },
        ],
      },
    }),
  ],
});
