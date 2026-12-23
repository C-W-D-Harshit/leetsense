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
const OPENJDK_LICENSE_PATH = fileURLToPath(
  new URL('./legal/OpenJDK-LICENSE.txt', import.meta.url),
);
const TEAVM_LICENSE_PATH = fileURLToPath(
  new URL('./legal/TeaVM-LICENSE.txt', import.meta.url),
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
        'javac/runtime.js',
        'javac/function-stubs.js',
        'javac/compiler.wasm',
        'javac/class-library.bin',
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
        {
          absoluteSrc: OPENJDK_LICENSE_PATH,
          relativeDest: 'licenses/OpenJDK-LICENSE.txt',
        },
        {
          absoluteSrc: TEAVM_LICENSE_PATH,
          relativeDest: 'licenses/TeaVM-LICENSE.txt',
        },
      );
    },
  },
  manifest: {
    name: 'LeetSense: VS Code-like Autocomplete & IntelliSense for LeetCode',
    description:
      'LeetCode autocomplete and IntelliSense for Python, Java, C++, JavaScript, and TypeScript.',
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
