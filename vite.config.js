import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The React client lives in /client. In dev, API calls are proxied to the Express server on :3000.
export default defineConfig({
  root: 'client',
  plugins: [react()],
  build: { outDir: '../dist', emptyOutDir: true },
  server: { port: 5173, proxy: { '/api': 'http://localhost:3000' } },
});
