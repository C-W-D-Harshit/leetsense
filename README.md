# LeetSense — VS Code-like IntelliSense for LeetCode

A Chrome extension (Manifest V3, built with [WXT](https://wxt.dev)) that adds real, client-side IntelliSense — completions, hover docs, signature help, and diagnostics — to LeetCode's Monaco editor. No backend, no AI, no local installs. Real language engines running entirely in the browser.

**Status:** Python Phase 1 is complete with `browser-basedpyright@1.39.9`; automated tests, strict TypeScript, the production build, and live LeetCode verification pass.

## Dev

WXT + TypeScript. The extension intentionally has no popup or React runtime.

```sh
npm install
npm run dev      # loads the extension in a dev browser
npm test         # protocol + prelude/remapping tests
npm run check    # tests + strict TypeScript + production build
```
