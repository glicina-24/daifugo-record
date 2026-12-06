import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

/** 画面（SPA）のビルド。出力は dist/client（サーバーが配信する。01 6-2） */
export default defineConfig({
  root: 'src/client',
  plugins: [react()],
  build: {
    outDir: '../../dist/client',
    emptyOutDir: true,
  },
  server: {
    // 開発時は API を npm run dev のサーバーへ転送する
    proxy: { '/api': 'http://localhost:3000' },
  },
});
