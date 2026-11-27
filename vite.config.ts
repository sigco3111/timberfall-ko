import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

// three-avbd is vendored at commit cd3ce90 (vendor/three-avbd, MIT): imported from its source, pinned by the copy.
const lib = (f: string) => fileURLToPath(new URL(`./vendor/three-avbd/src/lib/${f}`, import.meta.url));
export default defineConfig({
  // Relative paths: the game is served from a folder of its own on Patch's game host
  base: './',
  resolve: {
    alias: [
      { find: /^three-avbd\/advanced$/, replacement: lib('advanced.ts') },
      { find: /^three-avbd$/, replacement: lib('index.ts') },
    ],
    dedupe: ['three'],
  },
  server: { host: '127.0.0.1', port: 5341, strictPort: true },
  build: { target: 'es2022', outDir: 'docs', assetsInlineLimit: 0, chunkSizeWarningLimit: 4000, modulePreload: { polyfill: false } },
});
