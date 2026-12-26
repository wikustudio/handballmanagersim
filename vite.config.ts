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
        selfDestroying: true,
        registerType: 'autoUpdate',
        manifest: false,
        includeAssets: ['favicon.svg', 'apple-touch-icon.png', 'handballsim_official.png', 'icon-192.png', 'icon-512.png', 'maskable-icon-512.png'],
        workbox: {
          globIgnores: ['**/index.html'],
          maximumFileSizeToCacheInBytes: 15 * 1024 * 1024,
          globPatterns: ['**/*.{js,css,ico,png,svg,json,woff,woff2}'],
        },
      })
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('node_modules')) {
              if (id.includes('/three/')) return 'vendor-three';
              if (id.includes('/motion/') || id.includes('/framer-motion/')) return 'vendor-motion';
              if (id.includes('/recharts/') || id.includes('/chart.js/') || id.includes('/react-chartjs-2/') || id.includes('/d3-')) return 'vendor-charts';
              if (id.includes('/lucide-react/')) return 'vendor-icons';
              if (id.includes('/react-dom/') || id.includes('/react/') || id.includes('/zustand/')) return 'vendor-react';
              return undefined;
            }
            if (id.includes('/src/mod-data/handball_base_database.json')) {
              return 'data-mod-db';
            }
            if (id.includes('/src/data/tier12OriginalArenas')) {
              return 'data-arenas';
            }
            if (
              id.includes('/src/data/gameConstants') ||
              id.includes('/src/data/clubsData') ||
              id.includes('/src/data/demographicsData') ||
              id.includes('/src/data/realLifeAttendance') ||
              id.includes('/src/data/realWorldLogos')
            ) {
              return 'data-world';
            }
            return undefined;
          },
        },
      },
    },
    server: {
      allowedHosts: true,
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
