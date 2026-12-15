import react from '@vitejs/plugin-react';
import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vite';

// caracAL serves the built page itself, the dev server borrows its endpoints
// CARACAL=http://host:port pnpm dev-web points it at another caracAL
const CARACAL = process.env.CARACAL ?? 'http://localhost:924';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  server: {
    proxy: Object.fromEntries(
      ['/live', '/storage', '/history', '/log', '/data.js', '/al'].map((path) => [path, CARACAL]),
    ),
  },
});
