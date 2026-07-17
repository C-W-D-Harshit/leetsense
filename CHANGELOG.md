# Changelog

All notable changes to LeetSense are documented here.

## 1.1.0 — 2026-07-17

### Performance

- Replaced clangd's per-byte parsing and queue operations with linear,
  `Content-Length`-framed LSP I/O. Large responses are now decoded and parsed
  once, and message-sized argument spreads that could overflow the stack are
  gone.
- Changed clangd WebAssembly startup to resolve the module by URL, enabling
  Chrome's streaming compilation and compiled-WASM cache while avoiding a
  duplicate 90 MB JavaScript `ArrayBuffer` during initialization.
- Made Monaco discovery quiescent after editor activation. The bootstrap poll
  and page-wide mutation observer now stop in steady state and re-arm only when
  the tracked editor is lost.
- Made Pyright language-lazy: it starts on the first Python document sync
  instead of every LeetCode problem tab, then shuts down after five idle
  minutes when no Python session remains.
- Removed the extra bridge ping before completion, hover, and signature-help
  requests, reducing each feature operation from two serialized bridge round
  trips to one.

### Fixed

- Preserved clangd's Emscripten stdin read boundaries so C++ initialization and
  language features remain reliable in the packaged extension.
- A transient bridge failure now fails only the affected language request
  instead of permanently disabling LeetSense for the tab.

### Release engineering

- Made `package.json` the single release-version source for WXT manifests,
  release audits, and deterministic archive names.
- Added a release-version consistency gate covering `package.json`, the root
  lockfile entries, the generated extension manifest, and the packaged archive.

The implementation and measurement ledger are documented in
[`docs/specs/phase-3.1-spec.md`](docs/specs/phase-3.1-spec.md) and
[`docs/specs/phase-3.1-verification.md`](docs/specs/phase-3.1-verification.md).

## 1.0.0 — 2026-07-16

### Added

- Python 3 completions, hover documentation, signature help, and diagnostics
  powered locally by browser-basedpyright.
- JavaScript syntax diagnostics and TypeScript syntax/type diagnostics using
  LeetCode's bundled TypeScript language service.
- Ambient LeetCode judge types for linked lists, trees, and common node shapes.
- C++ semantic completions, hover documentation, signature help, and diagnostics
  powered locally by clangd 18 WebAssembly and matching libc++ headers.
- Automatic language-lazy C++ startup and five-minute idle teardown.
- Store identity and icons, privacy policy, third-party notices, deterministic
  dependency-license collection, and a release-package audit.

### Privacy

- No analytics, accounts, backend, remote code, data collection, or source-code
  transmission.
