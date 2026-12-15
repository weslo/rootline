import { defineConfig } from 'tsup';

export default defineConfig({
  entry: { cli: 'src/cli.ts', index: 'src/index.ts' },
  format: ['esm'],
  platform: 'node',
  target: 'node20',
  outDir: 'dist',
  clean: false, // dist/viewer lives here too
  dts: false,
  splitting: true,
  external: ['vite', 'sharp', '@vitejs/plugin-react', 'jiti', 'chokidar'],
});
