import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['favicon.ico', 'apple-touch-icon.png', 'icon.svg'],
        manifest: {
          id: '/',
          name: 'VV Farming',
          short_name: 'VV Farming',
          description:
            'A secure digital farming assistant platform connecting farmers, landowners, machine owners, and farm workers.',
          theme_color: '#15803d',
          background_color: '#fafaf9',
          display: 'standalone',
          orientation: 'portrait',
          start_url: '/',
          scope: '/',
          categories: ['agriculture', 'business', 'utilities'],
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          cleanupOutdatedCaches: true,
          skipWaiting: true,
          clientsClaim: true,
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
          globIgnores: ['**/vv-farming-logo-4096.png'],
          navigateFallback: '/index.html',
          navigateFallbackDenylist: [/^\/api\//, /^\/socket\.io\//],
          runtimeCaching: [
            {
              // Never cache authenticated or private API endpoints in the service worker
              urlPattern: ({ url }) =>
                url.pathname.startsWith('/api/auth') ||
                url.pathname.startsWith('/api/profile') ||
                url.pathname.startsWith('/api/bookings') ||
                url.pathname.startsWith('/api/security') ||
                url.pathname.startsWith('/api/ai') ||
                url.pathname.startsWith('/api/admin') ||
                url.pathname.startsWith('/api/blocks') ||
                url.pathname.startsWith('/api/reports') ||
                url.pathname.startsWith('/api/chats'),
              handler: 'NetworkOnly',
            },
            {
              // Allow offline resilience for public catalog and weather endpoints
              urlPattern: ({ url }) =>
                url.pathname.startsWith('/api/marketplace') ||
                url.pathname.startsWith('/api/machines') ||
                url.pathname.startsWith('/api/weather'),
              handler: 'NetworkFirst',
              options: {
                cacheName: 'vv-farming-public-api',
                networkTimeoutSeconds: 4,
                expiration: {
                  maxEntries: 50,
                  maxAgeSeconds: 60 * 60 * 24,
                },
              },
            },
            {
              urlPattern: ({ url }) => url.pathname.startsWith('/images/'),
              handler: 'CacheFirst',
              options: {
                cacheName: 'vv-farming-local-images',
                expiration: {
                  maxEntries: 60,
                  maxAgeSeconds: 60 * 60 * 24 * 7,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/images\.unsplash\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'vv-farming-images',
                expiration: {
                  maxEntries: 60,
                  maxAgeSeconds: 60 * 60 * 24 * 30,
                },
              },
            },
          ],
        },
        devOptions: {
          // Disabled in dev so Vite HMR/reloads never get served stale cached files
          enabled: false,
          type: 'module',
        },
      }),
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
    },
  };
});
