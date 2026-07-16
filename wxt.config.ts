import { fileURLToPath } from 'node:url';

import { defineConfig } from 'wxt';

const PYRIGHT_WORKER_PATH = fileURLToPath(
  new URL(
    './node_modules/browser-basedpyright/dist/pyright.worker.js',
    import.meta.url,
  ),
);

export default defineConfig({
  hooks: {
    'prepare:publicPaths'(_wxt, paths) {
      paths.push('pyright/pyright.worker.js');
    },
    'build:publicAssets'(_wxt, files) {
      files.push({
        absoluteSrc: PYRIGHT_WORKER_PATH,
        relativeDest: 'pyright/pyright.worker.js',
      });
    },
  },
  manifest: {
    name: 'LeetSense',
    description: "Client-side IntelliSense for LeetCode's Monaco editor",
    minimum_chrome_version: '116',
    permissions: ['offscreen'],
    content_security_policy: {
      extension_pages: "script-src 'self' 'wasm-unsafe-eval'; object-src 'self'",
    },
  },
});
