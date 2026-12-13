import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins:[react(),tailwind()],
  server:{ host:'localhost', port:8081, strictPort:false, fs:{ deny:['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/backend/database/data/**'] } },
});
