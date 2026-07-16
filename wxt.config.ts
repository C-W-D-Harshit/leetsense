import { fileURLToPath } from 'node:url';

import { defineConfig } from 'wxt';

const PYRIGHT_WORKER_PATH = fileURLToPath(
  new URL(
    './node_modules/browser-basedpyright/dist/pyright.worker.js',
    import.meta.url,
  ),
);
const THIRD_PARTY_NOTICES_PATH = fileURLToPath(
  new URL('./THIRD_PARTY_NOTICES.md', import.meta.url),
);
const PRIVACY_POLICY_PATH = fileURLToPath(
  new URL('./PRIVACY.md', import.meta.url),
);
const LLVM_LICENSE_PATH = fileURLToPath(
  new URL('./legal/LLVM-LICENSE.txt', import.meta.url),
);
const TYPEFOX_LICENSE_PATH = fileURLToPath(
  new URL('./legal/TypeFox-LICENSE.txt', import.meta.url),
);

export default defineConfig({
  hooks: {
    'prepare:publicPaths'(_wxt, paths) {
      paths.push(
        'pyright/pyright.worker.js',
        'clangd/clangd.js',
        'clangd/clangd.wasm',
        'clangd/clangd.worker.mjs',
        'clangd/clang-resource-headers.pack.gz',
      );
    },
    'build:publicAssets'(_wxt, files) {
      files.push(
        {
          absoluteSrc: PYRIGHT_WORKER_PATH,
          relativeDest: 'pyright/pyright.worker.js',
        },
        {
          absoluteSrc: THIRD_PARTY_NOTICES_PATH,
          relativeDest: 'THIRD_PARTY_NOTICES.md',
        },
        {
          absoluteSrc: PRIVACY_POLICY_PATH,
          relativeDest: 'PRIVACY.md',
        },
        {
          absoluteSrc: LLVM_LICENSE_PATH,
          relativeDest: 'licenses/LLVM-LICENSE.txt',
        },
        {
          absoluteSrc: TYPEFOX_LICENSE_PATH,
          relativeDest: 'licenses/TypeFox-LICENSE.txt',
        },
      );
    },
  },
  manifest: {
    name: 'LeetSense: VS Code-like IntelliSense for LeetCode',
    description:
      'Local IntelliSense for LeetCode with Python, JavaScript, TypeScript, and C++ support. All analysis stays on-device.',
    version: '1.0.0',
    homepage_url: 'https://leetsense.dev',
    minimum_chrome_version: '116',
    permissions: ['offscreen'],
    cross_origin_opener_policy: { value: 'same-origin' },
    cross_origin_embedder_policy: { value: 'require-corp' },
    content_security_policy: {
      extension_pages: "script-src 'self' 'wasm-unsafe-eval'; object-src 'self'",
    },
  },
});
