# LeetSense — VS Code-like IntelliSense for LeetCode

A Chrome extension (Manifest V3, built with [WXT](https://wxt.dev)) that adds real, client-side IntelliSense — completions, hover docs, signature help, and diagnostics — to LeetCode's Monaco editor. No backend, no AI, no local installs. Real language engines running entirely in the browser.

**Status:** design phase complete, MVP not yet started. Everything discussed and researched so far lives in `docs/`.

## Docs index

| Doc | What's in it |
|---|---|
| [docs/01-overview.md](docs/01-overview.md) | What we're building, goals, constraints, the plain-English explanation |
| [docs/02-research.md](docs/02-research.md) | All research findings: LeetCode internals, per-language engine options, MV3 rules, prior art (with sources) |
| [docs/03-architecture.md](docs/03-architecture.md) | The agreed architecture, component diagram, custom-code inventory, key design decisions |
| [docs/04-mvp.md](docs/04-mvp.md) | MVP scope (Python-only), what's in/out, definition of done, build order |
| [docs/05-roadmap-and-risks.md](docs/05-roadmap-and-risks.md) | Post-MVP phases, risks, open decisions still to make |
| [docs/specs/phase-0-spec.md](docs/specs/phase-0-spec.md) | Phase 0 spec: pipeline scaffolding + clangd spike, deliverables, acceptance criteria |

## TL;DR of the design

- LeetCode's editor is Monaco 0.55.3 with `window.monaco` exposed globally, and the page has **no CSP** — we hook it from a MAIN-world content script.
- The pluggable interface between the editor and language engines is **LSP**, not a custom interface — because the two best engines (Pyright for Python, clangd for C++) are ready-made LSP servers.
- Engines run in an **offscreen document** owned by the extension (workers + WASM allowed, immune to page CSP changes, and the only place SharedArrayBuffer for clangd can work).
- **MVP is Python-only** via `browser-basedpyright` (~3.2 MB gzipped, full type-inferred IntelliSense, zero custom engine code).
- JS/TS need nothing — LeetCode already ships Monaco's TS language service for free users.

## Dev

WXT + TypeScript scaffold. React exists only in the popup (per project rule: no React unless necessary).

```sh
npm install
npm run dev      # loads the extension in a dev browser
```
