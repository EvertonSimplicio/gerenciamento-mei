import path from 'path';
import { readFileSync } from 'fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// As variáveis VITE_* do .env.local (dev) ou do painel da Vercel (produção)
// são automaticamente expostas pelo Vite via import.meta.env
export default defineConfig({
  // Aparecem no rodapé do login. O número vem do package.json; a data é a do build.
  define: {
    __APP_VERSION__: JSON.stringify(JSON.parse(readFileSync(path.resolve(__dirname, 'package.json'), 'utf8')).version),
    __BUILD_DATE__: JSON.stringify(new Date().toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })),
  },
  server: {
    port: 3000,
    host: '127.0.0.1',
    proxy: { '/api': 'http://127.0.0.1:3001' },
  },
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, '.'),
    }
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks: {
          vendor: ['react', 'react-dom'],
          charts: ['recharts'],
        }
      }
    }
  }
});
