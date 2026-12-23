# 01 — Overview: What We're Building and Why

## The problem

LeetCode's code editor is dumb for free users. Type `nums.` in C++ or Python and you get no member suggestions, no docs on hover, no parameter hints, no error squiggles. VS Code has all of this. LeetCode sells the smart version as a Premium feature — their servers run real language servers (`wss://lsp-{lang}.leetcode.com/lsp`) and stream results back.

## The idea

A Chrome extension that adds those smarts **for free, running entirely inside the browser**. No server, no local installs, no AI code generation — real "language brains" (language servers / analyzers) that actually understand the code.

## How it works, in three steps

1. **Plug in.** LeetCode's editor is Monaco — the same editor component VS Code uses — and Monaco has official extension points ("providers") for completions, hover, signature help, and diagnostics. Our extension reaches into the page and registers into those extension points. LeetCode deliberately disables these UI widgets for free users; we flip them back on.

2. **Give each language a brain.** The providers alone know nothing — they need an engine that understands Python or C++. Research (see `02-research.md`) found ready-made engines that run in the browser:
   - **Python** → Pyright (the real type checker VS Code uses) has a maintained browser build (`browser-basedpyright`). Small, free, done.
   - **C++** → real clangd compiled to WebAssembly works in the extension's offscreen host. It starts automatically and lazily only when a C++ model is active, then tears down after the last C++ session's idle grace period. Phase 2 supplies the missing matching Clang resource headers; the automated semantic STL gate now passes.
   - **Java** → OpenJDK's own `javac`, compiled to WebAssembly with TeaVM. A small Java front end in `java-engine/` asks it for completions, hover, signatures, and diagnostics.
   - **JavaScript/TypeScript** → LeetCode already ships Monaco's TypeScript language service, so completions and hover work without another engine. LeetSense keeps its error diagnostics enabled and supplies the judge's ambient node types.

3. **Bridge them.** The editor lives in LeetCode's page; the engines run in the extension's own background context (an offscreen document — safer, more permissive, more memory). A small messaging bridge passes questions back and forth: "user typed `nums.` at line 5, what fits here?" → engine answers → editor shows the dropdown.

One extra trick: the code you write on LeetCode is a snippet, not a full program — `ListNode`, `TreeNode`, includes/imports are defined invisibly by LeetCode's judge. Before an engine analyzes the code, we glue that missing context on (a "prelude"), and strip it back off when mapping results to editor positions.

## Goals

- Pure client-side — no backend/server.
- No AI autocomplete or code generation.
- Integrate with LeetCode's **existing** Monaco editor (we don't replace the editor).
- Support multiple languages, architecture language-agnostic with pluggable engines.
- Use Monaco's completion, hover, signature help, and diagnostics APIs.
- Minimize custom code — reuse real language servers wherever they exist.

## Constraints

- Chrome Extension, Manifest V3.
- TypeScript. (Scaffold uses WXT; no framework UI runtime is shipped.)
- Runs entirely in the browser; users install nothing besides the extension.

## Where we are

Phases 0–2 are implemented. Python's automated and prior live gates pass;
JS/TS and C++ pass their complete automated gates, including a real browserless
clangd WebAssembly probe. Phase 3 produced the store identity/icons,
legal/privacy package, release audit, listing
copy, reviewer notes, disclosures, and promo tile. Production-Chrome/Windows/
low-RAM QA, real listing screenshots, a public policy URL, CWS submission, and
the release tag remain blocked external gates; see
`specs/phase-3-verification.md`. Phase 3.1's runtime performance implementation
is complete: linear clangd framing, streaming WASM loading, quiescent Monaco
discovery, language-lazy Pyright teardown, and ping-free feature requests all
pass automated gates. Its exact-build production-Chrome profiling/live pass is
recorded as blocked in `specs/phase-3.1-verification.md`.
Phase 3.2 adds timeout-based engine recovery, a five-minute restart cooldown,
smaller C++ completion responses, true-idle offscreen close/recreate, an
accessible Python/C++ lifecycle pill, and structured privacy-safe performance
logs. Automated gates pass. Production-Chrome lifecycle/screenshots remain a
manual gate, and the planned clangd memory threshold is dormant until the
pinned artifact exposes allocator-used bytes rather than its fixed capacity;
these changes are packaged as the v1.2.0 local release candidate. See
`specs/phase-3.2-verification.md`.
Phase 3.3 makes that Python/C++ lifecycle status interactive: users can stop,
start, or restart the shared per-language backend from the editor. The command
path, race handling, accessibility behavior, and release package pass automated
verification; live packaged-editor acceptance is blocked by the fresh-profile
Cloudflare challenge. See `specs/phase-3.3-verification.md`.
