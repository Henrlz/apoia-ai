import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // Em desenvolvimento, /api é repassado para a API local (sem precisar de CORS).
    proxy: {
      '/api': 'http://localhost:3333',
    },
  },
});
