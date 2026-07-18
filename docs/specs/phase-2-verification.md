# Phase 2 Verification Record

**Date:** 2026-07-16  
**Status:** IMPLEMENTATION COMPLETE — AUTOMATED GATES PASS; PRODUCTION-CHROME LIVE GATE BLOCKED  
**Implementation build:** `.output/chrome-mv3`

Phase 2's code and artifact are complete. C++ activates automatically from the Monaco language id; there is no popup, toggle, saved preference, or manual completion table. clangd remains lazy and starts only after a C++ document sync.

## Automated and static gates

| Check | Result | Evidence |
|---|---|---|
| Unit tests | PASS | `npm test`: 5 files, 29 tests |
| Strict TypeScript | PASS | `npm run compile` |
| Production build | PASS | WXT 0.20.27; Chrome MV3 output generated |
| Full automated gate | PASS | `npm run check` (includes the clangd acceptance test) |
| Protocol v3 | PASS | Language-tagged sync/features, snippets/filter text, malformed and capped payload coverage; removed CONFIG frames are rejected |
| Shared document mapper | PASS | Existing Python tests plus C++ round trips, boundaries, remapping, redeclaration and include-error filtering |
| Automatic lazy lifecycle | PASS | Fake-Port test proves zero construction before the first C++ sync, automatic boot on sync, and idle disposal |
| clangd engine acceptance | PASS | Deno Worker harness against the exact vendored artifact; no browser involved |
| Production manifest | PASS (static) | Only `offscreen` permission, COOP `same-origin`, COEP `require-corp`, WASM CSP; no popup action |
| Production assets | PASS (static) | WXT emits the clangd host worker and all four `/clangd/` assets |

The clangd acceptance run returned 43 completion items. The report's 18-name `VECTOR_MEMBERS` set is only a test oracle: it filters clangd's real LSP response to prove the results contain semantic `std::vector` members and requires `push_back` plus `size` as the minimum gate. It is not used by the extension runtime and does not supply completions. Hover contained the `vector` type, signature help returned both `push_back(value_type &&)` and `push_back(const_reference)` overloads, and diagnostics reported the intentional `const char[2]` to `int` initialization error.

## Sysroot gate and artifact provenance

The original failure was reproduced with diagnostic capture: libc++'s `cstddef` could not resolve Clang resource definitions such as `size_t` and `ptrdiff_t`, and the pinned WASM filesystem lacked `/lib/clang/18/include`. The fix keeps the pinned clangd artifact and supplies the matching LLVM 18 resource headers at boot, with the absolute `-resource-dir=/lib/clang/18` compile flag.

| Item | Value |
|---|---|
| clangd LLVM version | 18.1.2 |
| TypeFox source image | `ghcr.io/typefox/monaco-languageclient/clangd-wasm-build` |
| Source image digest | `sha256:751a6b12c5637f3e50432229cb4cbeb42deffef88f331be9716206fddb7057de` |
| TypeFox source revision | `d23725b88de0460fdb7b360bfe823ec850a1505a` |
| LLVM source tag | `llvmorg-18.1.2` |
| LLVM source commit | `26a1d6601d727a96f4301d0d8647b5a42760ae0c` |
| Resource pack contents | 229 files from `clang/lib/Headers` |
| Resource pack unpacked size | 6,940,616 bytes |
| Resource pack gzip size | 576,321 bytes |
| Pack builder | `scripts/build-clang-resource-pack.mjs` (deterministic gzip, `mtime: 0`) |
| Acceptance harness | `scripts/clangd-acceptance/run.mjs` |

| Vendored file | Bytes | SHA-256 |
|---|---:|---|
| `clangd.js` | 147,364 | `54def94a3e4f52e78434c9837c614e4cda52bb369dfee69bc514c9e4cd871812` |
| `clangd.wasm` | 90,164,050 | `6ab3801712c12703855afec9a71e24f93a2011c607ae0758d901650cde8989d6` |
| `clangd.worker.mjs` | 2,377 | `1cc2a32ec98449aad387610bcacb0ec62601b2187223e851e7dd2798fe7bde70` |
| `clang-resource-headers.pack.gz` | 576,321 | `cdf7b51f2d750c45724eca2710dd4dbd02da83745f0a3b505f77cf5dfd0ca803` |

## Implementation coverage

| Requirement | Result |
|---|---|
| Protocol v3 language routing | IMPLEMENTED |
| Automatic C++ activation from Monaco language | IMPLEMENTED (`cpp` confirmed live) |
| Popup, saved toggle, CONFIG path | REMOVED BY PRODUCT DECISION |
| Completion snippet insertion (`InsertAsSnippet`) | IMPLEMENTED |
| clangd LSP adapter over Emscripten stdio | IMPLEMENTED |
| Dedicated clangd host worker + pthread worker | IMPLEMENTED |
| Automatic lazy first-C++-sync boot and prelude-only warmup document | IMPLEMENTED |
| Five-minute zero-session teardown | IMPLEMENTED |
| Cooldown-bounded crash/hang policy | IMPLEMENTED in Phase 3.2 (one automatic recovery per five-minute cooldown; documents re-opened) |
| Shared Python/C++ remapping core | IMPLEMENTED |
| libc++-portable C++ prelude and judge node types | IMPLEMENTED |
| No settings UI or `storage` permission | IMPLEMENTED |

## Package measurements

| Measurement | Result |
|---|---|
| Total emitted-file bytes | 108,891,191 bytes |
| WXT unpacked summary | 108.88 MB |
| WXT Chrome zip | 23,639,099 bytes (23.64 MB) |
| clangd WASM | 90.16 MB |
| clang resource pack | 576.32 kB |
| clangd host worker bundle | 2.90 kB |
| Offscreen adapter chunk | 157.06 kB |
| Page MAIN bundle | 13.36 kB |
| Isolated bridge bundle | 9.04 kB |
| Popup JS / CSS | not emitted |

## Live definition-of-done checks

Helium was driven through Computer Use against the unpacked production build. Results from the superseded toggle build are not treated as final automatic-mode evidence.

| # | Check | Result |
|---|---|---|
| 1 | Python active: no LeetSense clangd worker; Python unaffected | PASS — Task Manager filter for the LeetSense ID returned no clangd task; Pyright completions remained available |
| 2 | Open C++ with no setup; `vector<int> v; v.` shows semantic STL members | BLOCKED — final v1.0.0 production-Chrome recheck unavailable |
| 3 | `ListNode`/`TreeNode` members and aligned diagnostics | PASS ON IMPLEMENTATION BUILD BEFORE AUTOMATIC AMENDMENT — runtime engine path unchanged; final v1.0.0 smoke blocked |
| 4 | Hover on `sort`; signature help in `v.insert(` | PASS ON IMPLEMENTATION BUILD BEFORE AUTOMATIC AMENDMENT — final v1.0.0 smoke blocked |
| 5 | Wrong-type C++ squiggle | PASS ON IMPLEMENTATION BUILD BEFORE AUTOMATIC AMENDMENT — `nullptr` → `int`, user line 6 |
| 6 | Snippet acceptance places cursor inside parentheses | PASS ON IMPLEMENTATION BUILD BEFORE AUTOMATIC AMENDMENT |
| 7 | Python ↔ C++ switching keeps engines and markers isolated | PASS ON IMPLEMENTATION BUILD BEFORE AUTOMATIC AMENDMENT; final v1.0.0 smoke blocked |
| 8 | Five-minute idle teardown; returning to C++ boots again | AUTOMATED PASS; LIVE TIMED CHECK BLOCKED |
| 9 | Phase 1 regression under the shipped COOP/COEP manifest | PASS — completion (`append`), `str.split` hover, `len(` signature help, and wrong-type diagnostic |
| 10 | Browser boot, warmup completion, resident memory, and worker measurements | BLOCKED — prior build logged C++ ready in 3,436 ms, but production-Chrome worker memory and post-warmup latency remain unavailable |

LeetCode's live Monaco C++ language id is confirmed as `cpp`. Worker-isolated
resident memory and instrumented post-warmup user latency remain unmeasured;
Phase 3 could not connect to production Chrome and does not present an estimate
as a measurement. See `phase-3-verification.md`.
