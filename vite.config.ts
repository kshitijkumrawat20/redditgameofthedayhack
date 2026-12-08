import { defineConfig } from 'vite';
import { devvit } from '@devvit/start/vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [
    react(),
    devvit({
      client: {
        build: {
          sourcemap: false,
          chunkSizeWarningLimit: 2000,
        },
      },
      server: {
        build: {
          sourcemap: false,
        },
      },
    }),
  ],
});
