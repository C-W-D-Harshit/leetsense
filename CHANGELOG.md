# Changelog

All notable changes to LeetSense are documented here.

## Unreleased

## 1.3.0 — 2026-12-23

### Added

- Added Java 25 support: completions, hover, signature help, and diagnostics
  from OpenJDK's `javac` compiled to WebAssembly, with LeetCode's `ListNode`,
  `TreeNode`, `Node`, and `Pair` types and its automatic imports. Java needs
  Chrome 137 or newer; other languages keep the Chrome 116 minimum.

## 1.2.2 — 2026-08-12

### Added

- Added persistent LeetSense branding beside LeetCode's `Saved` status so the
  product identity remains visible in editor screenshots.
- Added linked LeetSense and creator credits to the language-server action menu,
  plus a permanent Chrome Web Store review link in the extension popup.
- Added a neutral, one-time Chrome Web Store review reminder after at least one
  week, five qualified sessions across three active days, and 20 seconds of
  healthy editor inactivity.

### Privacy

- Kept review-reminder eligibility entirely on-device with only coarse session
  and active-day counts plus the one-time shown timestamp; no source code,
  visited URLs, selected languages, or activity history is retained or sent.
- Updated the privacy policy to disclose the local review-reminder state.

## 1.2.1 — 2026-08-12

### Added

- Made the Python and C++ status beside LeetCode's `Saved` label an accessible
  action menu for stopping, starting, or restarting the shared per-language
  language server across open tabs.

### Fixed

- Serialized manual lifecycle controls with automatic recovery so a stopped
  engine cannot be resurrected by document sync, bridge replay, or a stale boot,
  while Start and Restart reopen the newest retained documents.

Automated and package evidence, plus the remaining packaged-editor QA blocker,
are recorded in
[`docs/specs/phase-3.3-verification.md`](docs/specs/phase-3.3-verification.md).

## 1.2.0 — 2026-07-18

### Added

- Added backend-authored lifecycle status for Python and C++ beside LeetCode's
  `Saved` indicator. It stays visible, reports startup/restarts/failures, and
  does not show `Ready` until current diagnostics have reached the editor.
- Added privacy-safe structured performance logs for engine boot, document
  sync, diagnostics, feature latency, bridge reconnects, Port sessions, and UI
  lifecycle without logging source text or language-server payloads.
- Added a tested planned-restart policy for high clangd memory use. The live
  threshold remains dormant until the pinned clangd artifact exposes used heap
  rather than its fixed WebAssembly capacity.

### Performance

- Reduced C++ completion response work while preserving the full prelude and
  hover documentation after browserless measurements showed that trimming
  headers did not produce a reliable latency win.
- Closed the extension offscreen document after all engine sessions and clients
  have been idle through the existing five-minute grace period. The bridge
  recreates it automatically on the next Python or C++ request.

### Fixed

- Added timeout-based engine hang recovery with document replay, request
  quiescence, and a five-minute failure cooldown to prevent reboot loops.
- Made bridge reconnect replay the latest document before pending feature
  requests, while keeping later user actions recoverable after a failed race.
- Kept lifecycle UI synchronized across language switches, model swaps,
  navigation, extension reloads, idle teardown, and late session attachment.

### Release engineering

- Added a tag-driven GitHub Release workflow. An exact `vX.Y.Z` tag matching
  the canonical package version runs every release gate, builds the
  deterministic Chrome ZIP, and publishes it with a SHA-256 checksum.
- Kept Chrome Web Store submission manual and added fail-closed guards against
  malformed tags, mismatched versions, implicit tag creation, and release-asset
  replacement.

The implementation and measurement ledger are documented in
[`docs/specs/phase-3.2-spec.md`](docs/specs/phase-3.2-spec.md) and
[`docs/specs/phase-3.2-verification.md`](docs/specs/phase-3.2-verification.md).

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
