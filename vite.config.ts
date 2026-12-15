import path from 'node:path';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const here = path.dirname(fileURLToPath(import.meta.url));

// The viewer is built once into dist/viewer and copied by `rootline build`.
// base './' keeps every asset relative (Claude artifacts and any static host).
export default defineConfig({
  root: path.join(here, 'src/viewer'),
  base: './',
  plugins: [react()],
  publicDir: false,
  build: {
    outDir: path.join(here, 'dist/viewer'),
    emptyOutDir: true,
    assetsInlineLimit: 0,
    sourcemap: false,
    target: 'es2020',
    cssCodeSplit: false,
    modulePreload: { polyfill: false },
  },
  server: { fs: { allow: [here] } },
});
