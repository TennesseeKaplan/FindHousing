import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: {
    rolldownOptions: {
      input: ['index.html', 'explore/index.html'],
    },
  },
  server: {
    proxy: {
      '/api/rentcast': 'http://127.0.0.1:3001',
    },
  },
});
