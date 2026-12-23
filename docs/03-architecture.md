# 03 — Architecture

## The key design decision: the pluggable interface is LSP, not a custom interface

The original sketch proposed a custom interface per language engine:

```ts
interface LanguageIntelligence {
  initialize(): Promise<void>;
  updateCode(code: string): void;
  getCompletions(code: string, position: number): Promise<CompletionItem[]>;
  getHover?(code: string, position: number): Promise<Hover | null>;
  getDiagnostics?(code: string): Promise<Diagnostic[]>;
}
```

Research changed this. The two best engines — `browser-basedpyright` (Python) and clangd-WASM (C++) — are **ready-made LSP servers speaking JSON-RPC over worker postMessage**. A custom interface would force us to write a per-engine adapter for each. Standardizing on LSP means:

- **One shared adapter** (LSP ↔ Monaco providers) serves every language.
- Ready-made LSP engines plug in with **zero engine code**.
- Java is the exception: `javac` is a library, not an LSP server, so `java-engine/` returns the extension's own result types directly and skips LSP.
- Position encoding, incremental sync (`didChange`), capabilities negotiation — all already specified by LSP instead of designed by us.

Note: we speak **raw LSP** with our own thin client — TypeFox's `monaco-languageclient` is off the table because since v7 it requires its own patched Monaco build with strict version pairing and cannot attach to LeetCode's page-provided Monaco (see `02-research.md` §6).

## Component diagram

```
LeetCode page (MAIN world — where window.monaco lives)
  monaco-hook.ts   — defineProperty trap on window.monaco at document_start;
                     wraps monaco.editor.create() and editor.updateOptions();
                     force-enables hover/suggest/parameterHints that LeetCode disables
  monaco-hook.content.ts — registers Monaco providers (completion, hover, signature help),
                           full-text document sync, setModelMarkers diagnostics, and the
                           backend-authored LSP lifecycle status/menu;
                           sends engine-agnostic typed requests only
        │
        │ window.postMessage (MAIN world has no chrome.runtime)
        ▼
content script (ISOLATED world)
  bridge.ts        — validated relay; forwards diagnostics/status pushes and
                     correlated non-replayed lifecycle controls
        │
        │ chrome.runtime Port (via service worker, which creates/closes the offscreen doc)
        ▼
offscreen document (extension page: wasm-unsafe-eval CSP; COOP/COEP manifest keys
                    → crossOriginIsolated for SharedArrayBuffer)
  engine-host.ts   — language-keyed sessions; watchdog/cooldown recovery, serialized
                     user controls, status pushes, idle teardown, and true-idle notification
  python adapter   — LSP client + LeetCode prelude wrapping + position remapping
        ├── pyright.worker.js      browser-basedpyright, used as-is (MVP)
        ├── clangd worker          clangd.wasm as-is, needs SAB threads (phase 2)
        └── java-host.worker.ts    javac.wasm (WasmGC, Chrome 137+) + Java 25
                                   API signatures; stateless request/response
```

### Why engines live in an offscreen document (not in-page blob workers)

leetcode.com currently has **no CSP**, so in-page workers would work today. We still use the offscreen document because:

1. **Robustness** — a CSP appearing on leetcode.com someday breaks in-page workers; the offscreen doc is immune.
2. **clangd requires it** — SharedArrayBuffer needs crossOriginIsolation, impossible on LeetCode's page; only achievable in an extension-controlled page via COOP/COEP manifest keys.
3. **MV3 bundling** — engine code must ship in the extension package anyway (no remote code allowed).
4. **Uniformity** — one host for all engines, one lifecycle, one CSP story.

Cost: two extra message hops (~1–2 ms each). Irrelevant next to engine analysis time. The container is not permanent: after the last engine Port disappears, backends reuse their five-minute teardown grace, then the host asks the service worker to fresh-probe true idle and close the offscreen document. The next request recreates it through `ENSURE_OFFSCREEN`.

## The doc-manager (unavoidable LeetCode-specific custom code)

Phase 1 places the doc-manager in the offscreen Python adapter. This supersedes the earlier page-side sketch: raw LSP and prelude-shifted coordinates never cross into the LeetCode page.

User code on LeetCode is a snippet, not a full program. The judge invisibly provides `ListNode`, `TreeNode`, `Node`, includes/imports, etc. Engines analyzing the raw snippet would report bogus errors and miss types.

The doc-manager maintains a **virtual document = per-language prelude + user code**:

- Python prelude: `ListNode`/`TreeNode`/`Node` class stubs + `from typing import List, Optional` (matching LeetCode's environment).
- C++ prelude: `#include <bits/stdc++.h>`, `using namespace std;`, struct definitions.
- Java has no text prelude: `java-engine/` adds the judge's imports to the syntax tree and its classes as separate files, so positions need no remapping.

Responsibilities:

1. Prepend prelude before sending `didOpen`/`didChange` to the engine.
2. Remap all positions in both directions (editor ↔ engine) by the prelude's line offset.
3. Drop diagnostics whose range falls inside the prelude.
4. Language-id mapping: LeetCode slugs (`python3`, `cpp`, `java`) ↔ Monaco language ids ↔ engine.

## Data flow (completion example)

1. User types `nums.` — Monaco calls our `CompletionItemProvider.provideCompletionItems(model, position)`.
2. The page flushes any pending typed `DOC_SYNC`, then sends an engine-agnostic completion request through the bridge.
3. The offscreen Python adapter offsets the editor position and sends LSP `textDocument/completion` to Pyright.
4. The adapter maps LSP completion items into Protocol v2; the page maps those items into Monaco suggestions.
5. Diagnostics are push-based: Pyright sends `textDocument/publishDiagnostics`; the offscreen adapter filters/remaps them and the page applies Monaco markers.
6. Lifecycle status is also push-based: the backend sends `starting`, `ready`,
   `restarting`, `unavailable`, `stopped`, or `off`; the first live-document
   diagnostics push is delivered before that session becomes ready, including
   when it attaches to an already-warm backend. The page shows an accessible
   status-menu button beside LeetCode's `Saved` label for Python/Java/C++ and never
   invents a JS/TS engine state.
7. A Stop, Start, or Restart action uses its own correlated MAIN → isolated →
   offscreen command. The shared per-language backend is the status authority,
   broadcasts changes to every attached same-language tab, and retains the
   latest documents while stopped. Control frames are never replayed after a
   bridge disconnect.

Code sync: `model.onDidChangeContent` → (debounced) → full-text LSP `didChange`. LeetCode snippets are small, and a pending change is flushed before every feature request.

## Per-language engine matrix

| Language | Engine | Custom engine code | Size (gz) | Notes |
|---|---|---|---|---|
| Python 3 | browser-basedpyright (LSP worker) | **0** | ~3.2 MB | Real type inference; boots lazily for an active Python model and tears down after idle. |
| C++ | clangd.wasm (LSP worker) | **0** | ~19.8 MB gzip / 90.2 MB raw for the pinned build | Needs SAB/crossOriginIsolated offscreen doc. Boots lazily for an active C++ model and tears down after idle. |
| Java | OpenJDK `javac` via TeaVM + `java-engine/` front end | ~1,200 lines of Java | ~1.2 MB | Needs Chrome 137 (WebAssembly `try_table`). Boots lazily and tears down after idle. |
| JS / TS | — none needed — | **0** | 0 | LeetCode already ships Monaco's ts.worker for free users. |

## Custom code inventory (the "minimize custom code" answer)

| Piece | Est. size | Reuse |
|---|---|---|
| Monaco hook + widget re-enable | ~300 lines | Technique proven by MIT-licensed [LeetCode-IntelliSense](https://github.com/SampannaNampalli/LeetCode-IntelliSense) |
| MAIN ↔ ISOLATED ↔ offscreen bridge | ~200 lines | — |
| LSP ↔ Monaco provider adapter | ~600–800 lines | `vscode-jsonrpc`, `vscode-languageserver-types` |
| doc-manager (preludes + remapping) | ~300 lines + per-language prelude data | — (domain-specific) |
| Engine host (offscreen) | ~200 lines | — |
| Java front end (`java-engine/`) | ~1,200 lines | `javac`, `teavm-javac` |

## Failure / degradation behavior

- Monaco global never appears, or `editorKind` is CodeMirror → extension no-ops silently.
- Engine feature requests time out twice consecutively → the shared backend reports `restarting`, disposes/reboots the client, and re-opens live documents. Automatic failure recovery is limited to one restart per five-minute cooldown; another failure inside it reports `unavailable` instead of looping.
- Initial boot or recovery fails → the status indicator reports `Unavailable` with concise detail; providers continue degrading to empty results and LeetCode's stock behavior remains.
- A user stops Python, Java, or C++ → that shared language backend reports `Stopped`,
  clears diagnostics, retains current document snapshots, and rejects features
  without booting until Start or the offscreen-host lifetime resets the state.
- No engine Ports and no live/booting backends → the offscreen host signals a candidate; the service worker performs a fresh probe before closing, so it never trusts a stale idle signal.
- Unsupported language selected → no providers registered; nothing changes for the user.
- Duplicate suggestions vs LeetCode's basic word-completion → dedupe/suppress in the adapter (open detail, resolve during MVP).

## Stack

- **WXT** (already scaffolded) — MV3 extension framework; handles manifest generation, MAIN-world content script entrypoints, dev reload.
- **TypeScript** everywhere. No popup or React runtime is shipped.

## Repository layout

Structure principle: **folders mirror runtime contexts.** The extension spans four isolated JS worlds (MAIN world, ISOLATED world, service worker, offscreen document); the biggest maintenance trap is confusion about what runs where and who may import what — so the layout makes it physical.

```
leetsense/
├── wxt.config.ts               # manifest overrides (worlds, CSP, offscreen perm)
├── docs/                       # design docs + specs live with the code
├── entrypoints/                # WXT convention: one entry per runtime context
│   ├── background.ts           # SW — offscreen ensure, fresh idle probe, close
│   ├── monaco-hook.content.ts  # MAIN — Monaco hook, providers, sync, markers, status
│   ├── bridge.content.ts       # ISOLATED — validated window ↔ Port relay
│   ├── offscreen/
│   │   ├── index.html
│   │   ├── main.ts             # engine-host bootstrap
│   │   └── engine-host.ts      # sessions, routing, recovery, true-idle signal
├── lib/
│   ├── bridge/                 # bounded reconnect policy
│   ├── offscreen/              # true-idle + document lifecycle controllers
│   ├── observability/          # privacy-safe structured console logging
│   ├── monaco/                 # status indicator + TS diagnostics controller
│   └── engines/python/
│       ├── prelude.ts          # judge-provided Python names
│       ├── doc-manager.ts      # pure prelude glue + position remap
│       └── pyright-client.ts   # worker boot + raw LSP translation
├── utils/protocol.ts           # typed and runtime-validated cross-context contract
├── tests/
│   ├── protocol.test.ts
│   └── doc-manager.test.ts
└── .output/.../pyright/        # pinned worker copied from node_modules at build time
```

### Layout rules

1. **Keep engine-specific logic in `lib/engines/`.** Prelude math and LSP translation stay out of the page and bridge.
2. **The MAIN-world entry imports only the engine-agnostic protocol.** It never imports `browser.*`, the offscreen host, or Pyright types.
3. **`utils/protocol.ts` is the API.** All cross-context messages are discriminated unions with runtime validation and size caps.
4. **Workers are packaged extension assets**, never blob or remote URLs. Prebuilt third-party workers are copied byte-for-byte at build time; future custom workers can use WXT entrypoints.
5. **Test what's pure, verify browser lifecycles live.** Protocol validation and position remapping run under Vitest; hook/bridge/worker behavior uses the phase checklist.

### Anti-patterns to avoid

- A shared `utils/` dumping ground — utilities live in the layer that owns them.
- Barrel `index.ts` files re-exporting across layers — they hide boundary violations.
- Language-specific logic inside `lsp-adapter.ts` — it must stay language-agnostic; differences belong in engine descriptors.

## Performance model (why this doesn't lag the LeetCode tab)

The heavy work never touches the tab's main thread — and in fact never touches the tab's *process*:

- **Engines run in web workers inside the offscreen document.** That is a separate thread in a separate renderer process from the LeetCode tab. Pyright analyzing code or clangd indexing headers competes with the tab for nothing — not the main thread, not even the tab's process CPU quota.
- **What does run on the tab's main thread:** the hook, provider callbacks, full-text capture for debounced sync, and Monaco marker application. Prelude concatenation, LSP translation, and remapping stay offscreen.
- **Providers are async by design.** Monaco's suggest widget awaits provider promises without blocking typing or rendering; a slow engine means later suggestions, never dropped frames.
- **Message hops** (postMessage → Port → worker) cost ~1–2 ms each and serialize only small payloads (code text in KB, completion lists).

The real perf risks and their mitigations:

| Risk | Mitigation |
|---|---|
| Sending the full document every keystroke | ~250 ms debounce + flush-before-request; snippets are only a few KB |
| Very large completion lists serialized across the bridge (pyright can return 1000+ items) | Acceptable at KB scale; cap/filter in the adapter if measured to matter |
| clangd's 2 GiB initial shared-memory reservation and growing resident pressure | C++ engine is language-lazy, tears down after the last C++ session's idle grace, and the container then closes. The tested planned-restart policy awaits a truthful allocator-used metric from the pinned artifact. |
| Engine boot/restart cost (pyright ~1–3 s; clangd several seconds) | Boot lazily on first language sync and show backend-authored Starting/Restarting/Ready status instead of a silent wait. |
| A wedged worker that does not fire `onAbort` | Typed 15 s feature timeouts; two consecutive timeouts reuse crash recovery; five-minute cooldown prevents restart loops. |
