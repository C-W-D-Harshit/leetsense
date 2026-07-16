import { defineConfig } from 'wxt';

export default defineConfig({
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
