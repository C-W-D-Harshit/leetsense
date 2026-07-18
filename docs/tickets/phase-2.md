# Phase 2 Implementation Tickets

**Spec:** `docs/specs/phase-2-spec.md`
**Status:** IMPLEMENTED — AUTOMATED GATES PASS; FINAL PRODUCTION-CHROME GATE BLOCKED

P2-1 is the critical path and a hard gate — nothing merges to main until it passes. P2-2 and P2-3 can start in parallel with P2-1; P2-4 onward depend on P2-1's artifact.

## P2-1 — Sysroot fix (BLOCKING GATE)

**Status:** DONE — semantic `std::vector` gate passes against the vendored artifact.

- Reproduce the spike's `std::vector` zero-Sema failure **with diagnostic capture** (the header errors behind "Indexed c++23 standard library (incomplete due to errors)" are unrecorded).
- Fix in order: (1) include-path/flag configuration via clangd fallback flags or virtual `compile_flags.txt`; (2) re-extract/rebuild the artifact from the pinned TypeFox image with a complete sysroot; (3) newer artifact/LLVM.
- Pin the corrected artifact: per-file SHA-256, sizes, toolchain provenance.
- Turn the check into a permanent scripted acceptance test (LSP conversation against the worker, no page): `#include <vector>` + `v.` must return Sema-backed members.
- If unfixable in the timebox: write the verdict, update open decision 1 in `docs/05-roadmap-and-risks.md`, stop the phase.

**Gate:** automated `std::vector` Sema member-completion test passes against the vendored artifact. Identifier fallbacks fail the test.

## P2-2 — Manifest isolation + vendored assets

**Status:** IMPLEMENTED — static/build gate passes; live isolation regression is pending.

- Add `cross_origin_opener_policy: same-origin` and `cross_origin_embedder_policy: require-corp` to the shipped manifest (spike-verified values).
- Vendor `clangd.js` / `clangd.wasm` / `clangd.worker.mjs` under `/clangd/` via the WXT public-asset hook pattern (as pyright).
- Re-run phase 1 verification steps 1–8 on the new manifest (COEP is the global-blast-radius change).

**Gate:** `crossOriginIsolated === true` in the production offscreen document; all phase 1 checks still pass.

## P2-3 — Protocol v3 + automatic language routing

**Status:** IMPLEMENTED — strict TypeScript and validator tests pass; live Python smoke is pending.

- `utils/protocol.ts`: `language: 'python3' | 'python' | 'cpp'` on `DOC_SYNC` and feature requests; both Python ids route to Pyright; `CompletionItem.insertTextFormat?/filterText?`; validators + caps in the established discipline.
- Refactor `engine-host.ts`: language-keyed routing to backends behind a common interface extracted from `PythonEngineHost`; python paths behaviorally unchanged.
- Bridge relays both supported languages automatically; no settings storage or enable/disable protocol exists.

**Gate:** TypeScript strict + validator tests; python traffic byte-identical behavior (phase 1 live smoke passes on the refactor).

## P2-4 — C++ engine adapter

**Status:** IMPLEMENTED — browserless four-feature clangd gate and lifecycle tests pass; extension-worker live gate is pending.

- `ClangdClient` mirroring `PyrightClient`'s surface (open/update/close/completion/hover/signatureHelp, onDiagnostics/onCrash), LSP over the clangd worker using the spike harness transport verbatim.
- Lifecycle: lazy boot on first C++ `DOC_SYNC`; prelude-only warmup document immediately after boot (pre-build the preamble); idle teardown after ~5 min with zero C++ sessions.
- Crash policy identical to Python (fail pending, empty diagnostics). The Phase 2 once-per-offscreen reboot budget is superseded by Phase 3.2's five-minute recovery cooldown and hang watchdog.
- Sessions: `file:///src/tab-<n>.cpp` per Port, `didClose` on disconnect.

**Gate:** scripted Port client (no page): first C++ sync automatically boots → Sema completion with types → hover → signature → diagnostic push → last session closed → teardown observed after grace period.

## P2-5 — C++ prelude + shared remap core

**Status:** DONE — Python and C++ remapping tests pass.

- Extract pure remap functions from `lib/engines/python/doc-manager.ts` into a language-agnostic core (prelude line count + declared names as parameters); Python doc-manager becomes thin config; existing python tests pass unchanged.
- C++ prelude: explicit standard-header list (**no `<bits/stdc++.h>` — libc++ sysroot**), `using namespace std;`, LeetCode-faithful `ListNode`/`TreeNode`/`Node` definitions; redeclaration tolerance verified and filtered like python.
- Diagnostics filtering: prelude ranges dropped; include-errors mis-anchored to early user lines verified and handled.
- Vitest: shared-core round-trips for both preludes, C++ boundary cases, include-error filtering.

**Gate:** all tests green; no Chrome/Monaco imports in the core; python suite untouched and green.

## P2-6 — Automatic page features

**Status:** IMPLEMENTED — build/static gates pass; live language-id and interaction gate is pending.

- Verify LeetCode's Monaco language id for C++ on the live site (expected `cpp`) — first task, single constant.
- Register cpp completion (triggers `.`, `>`, `:`), hover, signature help (`(`, `,`) providers automatically for the C++ Monaco language id.
- Snippet support: `insertTextFormat === 2` → Monaco `InsertAsSnippet`.
- Doc sync tagged with the model's language; Python3/Python ↔ C++ switching clears/re-issues markers per language.
- No popup or setting: entering a C++ model is the activation signal; non-C++ models never start clangd.
- Extend `__leetsense_cleanup` to all new disposables.

**Gate:** live LeetCode: open C++ → full feature set works without setup; switch to Python → Python remains correct and clangd idles out.

## P2-7 — Verification + docs closeout

**Status:** AUTOMATED CLOSEOUT DONE — live automatic-mode verification in progress.

- Run all 10 verification steps from spec §5-D7 (including language-lazy zero-cost and clangd teardown); record measurements: boot time, post-warmup first-completion latency (< 1 s target), worker-isolated resident memory (also re-measure pyright per the phase 1 note), packaged size.
- Write `docs/specs/phase-2-verification.md`; update `docs/05-roadmap-and-risks.md` (sysroot row, memory rows, open decision 1 close-out), `docs/01-overview.md`, AGENTS.md status + docs index.

**Gate:** every acceptance criterion in spec §6 checked; docs match shipped reality.
