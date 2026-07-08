import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Proxying /api to the backend during development means the frontend can
// call a relative path ("/api/ping") instead of hardcoding
// "http://localhost:3001", and avoids any cross-origin complications in
// dev regardless of how CORS is configured on the server.
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': 'http://localhost:3001',
    },
  },
});
