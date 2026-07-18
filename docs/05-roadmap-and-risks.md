# 05 — Roadmap, Risks, Open Decisions

## Roadmap

| Phase | What | Depends on |
|---|---|---|
| **0 — Scaffolding + spike** | MAIN-world hook, bridge, offscreen host, dummy end-to-end completion. In parallel: **clangd-in-offscreen crossOriginIsolation spike** (decides the whole C++ strategy). | — |
| **1 — Python (MVP)** | browser-basedpyright + preludes. Cheapest real-LSP win; validates the full pipeline. See `04-mvp.md`. | Phase 0 |
| **1.1 — JS/TS diagnostics** *(implemented; final Chrome gate blocked)* | Turn on the diagnostics of LeetCode's already-bundled TS language service (red squiggles) + ambient ListNode/TreeNode types via `addExtraLib`. MAIN-world-only change, no engine. See `docs/specs/phase-1.1-spec.md`. | Phase 1 |
| **2 — C++** *(implemented; final Chrome gate blocked)* | clangd.wasm in the verified offscreen host, automatically language-lazy so its 2 GiB virtual reservation never hits users without an active C++ model. The sysroot and browserless semantic engine gates pass; final production-Chrome measurements are blocked. | Phase 1 + sysroot gate |
| **3 — Polish & publish v1.1** *(local RC complete; external gates blocked)* | v1.1.0 identity/icons/licenses/privacy, single-package decision, automated release audit, listing copy/reviewer notes/disclosures/promo, and docs are complete. Production-Chrome/Windows/low-RAM QA, real screenshots, public policy URL, CWS submission/review, and tag remain. See `docs/specs/phase-3-verification.md`. | Phases 1.1 + 2 implemented |
| **3.1 — Runtime performance** *(implementation complete; live profiling blocked)* | Linear clangd framing, streaming WASM loading, quiescent Monaco discovery, language-lazy Pyright teardown, and ping-free feature requests. Automated/release gates pass; exact-build production-Chrome M1–M9 profiling and live regression remain. | Phase 3 local RC |
| **3.2 — Engine resilience & lifecycle UX** *(v1.2 local RC complete except clangd used-heap metric; external QA remains)* | Timeout watchdog + cooldown recovery, smaller clangd completion workload, true-idle offscreen close/recreate, backend-authored status pill, and structured local performance logs are packaged as v1.2.0. The planned memory-restart policy is tested, but the pinned artifact exposes capacity rather than allocator-used bytes. | Phase 3.1 |
| **4 — Java** *(deferred post-v1, demand-gated)* | **Diagnostics-only via `teavm-javac`** (real javac as WasmGC worker module) — decided 2026-07-16, see `02-research.md` §5 round 2. Glue only: adapter + Java prelude + shared remap core; no custom LSP. Completions deferred to teavm-javac's upstream roadmap (or a CheerpJ license negotiation). | v1 shipped + demand signal (open decision 2) |
| **Later** | Options UI, CodeMirror editor kind, leetcode.cn, ruff lint tier. | — |

## Risks

| Risk | Impact | Mitigation |
|---|---|---|
| **clangd offscreen isolation** — RESOLVED 2026-07-16: offscreen and dedicated worker were isolated, SAB worked in both, and clangd returned a Sema-backed completion | Whole C++ plan | Proceed with the offscreen host; retain the extension-tab fallback only as a compatibility contingency. |
| **LeetCode churn** — Monaco version bump, loader change, CSP appearing, wider CodeMirror rollout | Extension silently breaks | Keep the page-facing surface tiny and version-tolerant (only stable Monaco provider APIs); feature-detect everything; no-op gracefully; re-verify headers at ship time. |
| **Extension size with clangd** — pinned artifact is 90.16 MB raw / ~20 MB compressed (MV3 forbids CDN lazy-load; CWS limit is 2 GB) | User friction | CLOSED FOR V1: ship one 23.75 MB zip. Runtime remains language-lazy; a split would add a second listing, review, and cross-extension coordination. |
| **clangd 2 GiB initial shared-memory reservation and resident-memory ratchet** | Low-RAM machines; possible long-session wedge | Start only for active C++ models, tear down after the last session's idle grace, then close the offscreen container. Phase 3.2's planned-restart policy is ready, but the pinned wasm needs a truthful allocator-used export before the 1.25 GiB threshold can be enabled. |
| **Pinned clangd sysroot** — RESOLVED 2026-07-16: the WASM filesystem lacked matching Clang resource headers, breaking libc++ fundamental types | C++ quality blocker | Ship the deterministic LLVM 18.1.2 resource-header pack and absolute resource directory; keep semantic `std::vector` completion in `npm run check`. |
| **Duplicate suggestions** vs LeetCode's basic word-completions | UX noise | Automated provider behavior is stable; final production-Chrome observation remains part of the blocked QA pass. |
| **browser-basedpyright is a fork of an abandoned fork**; README disclaims support outside its playground | Maintenance | Re-verified 2026-07-16: npm latest remains pinned `1.39.9`, modified 2026-07-14. The LSP boundary preserves replacement options. |
| **Pyright runtime cost** — measured at 559 ms boot-to-ready and 51.4 ms from request to first visible completion; Helium reported 69.8 MB for the extension-details process, but did not isolate the two workers | UX | Phase 3.1 makes Pyright language-lazy on first Python model sync and applies five-minute idle teardown. Prior component latency totals 610.4 ms, below the 3 s fallback threshold; exact-build Chrome M8 and worker memory remain required. |
| **TypeScript `Node` collides with the DOM global** | A LeetCode constructor declaration would produce TS2403 before user code is checked | Merge only LeetCode instance fields into the existing global `Node` interface; do not redeclare its constructor. `ListNode` and `TreeNode` retain constructors. |
| **Public release URLs unavailable** — `leetsense.dev` did not resolve from the release environment on 2026-07-16 | CWS homepage/privacy policy cannot be submitted accurately | Publish the site and the current policy at `https://leetsense.dev/privacy`, then verify both as a signed-out visitor before submission. |
| **Transitive crypto advisory** — npm reports five low-severity findings through `browser-basedpyright` → `crypto-browserify` → `elliptic`, with no upstream fix | Supply-chain review | Recorded in the phase 3 verification report. The package is pinned; re-audit before submission and replace/update the browser engine when upstream resolves it. |

## Decisions closed for v1

1. **C++ engine:** decided and implemented — clangd in the offscreen host, automatic and language-lazy. The sysroot gate passes; no curated fallback tier is needed.
2. **Java in v1:** deferred to phase 4 and demand-gated. v1 ships Python,
   JavaScript/TypeScript, and C++.
3. **Ruff WASM:** skipped for v1. Pyright diagnostics remain the only Python
   diagnostics tier.
4. **Distribution:** one extension. The final archive is 23.75 MB; language-lazy
   clangd avoids runtime cost for non-C++ users, while a pack split would double
   listing/review/release surface and add fragile cross-extension coordination.

## Ship-time fact status (2026-07-16)

- **Blocked:** live problem-page headers. A non-browser request receives a
  Cloudflare challenge response whose CSP/COOP/COEP describe the challenge, not
  the problem page; production Chrome is unavailable.
- **Blocked:** final Monaco version and `lc-monaco` mechanism confirmation in
  production Chrome. Last valid evidence remains Monaco 0.55.3.
- **Partial:** clangd artifact hashes/sizes and browserless runtime behavior pass;
  production-Chrome and low-memory measurements are blocked.
- **Pass:** `browser-basedpyright` is still published; npm `latest` is the pinned
  `1.39.9` and registry metadata was modified 2026-07-14.
