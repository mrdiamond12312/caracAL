import react from '@vitejs/plugin-react';
import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vite';

// caracAL serves the built page itself, the dev server borrows its endpoints
const CARACAL = 'http://localhost:924';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  server: {
    proxy: { '/live': CARACAL, '/storage': CARACAL, '/data.js': CARACAL, '/al': CARACAL },
  },
});
