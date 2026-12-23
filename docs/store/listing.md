# Chrome Web Store Listing — v1.3.0

## Identity

- **Name:** LeetSense: VS Code-like Autocomplete & IntelliSense for LeetCode
- **Category:** Developer Tools
- **Language:** English
- **Single purpose:** Adds IntelliSense to LeetCode's code editor.
- **Short description (89/132 characters):** LeetCode autocomplete and IntelliSense for Python, Java, C++, JavaScript, and TypeScript.

## Detailed description

Bring VS Code-like language intelligence to LeetCode's Monaco editor without
installing a local language server or sending code to a backend.

LeetSense uses real language engines inside Chrome to provide:

- Semantic code completions with type information
- Hover documentation
- Function signature help
- Inline diagnostics and error squiggles
- LeetCode judge types such as ListNode and TreeNode

Supported in v1:

- Python 3 — browser-basedpyright
- Java 25 — OpenJDK's javac compiled to WebAssembly
- JavaScript and TypeScript — LeetCode's bundled TypeScript service
- C++ — clangd 18 WebAssembly with libc++ headers

Private by design:

- All code analysis runs on your device
- No AI or code generation
- No account, analytics, telemetry, advertising, or transmitted usage data
- No source code leaves the browser
- No remote code or backend service
- The one-time review reminder keeps only coarse eligibility counters and its
  shown state locally in the browser

LeetSense starts automatically on LeetCode problem pages. Its toolbar popup
summarizes language support and provides a permanent review link, with no
configuration screen. Python, Java, and C++ show a LeetSense-branded engine state
beside LeetCode's `Saved` indicator, so startup and recovery are visible without
covering the editor. The C++ engine is intentionally language-lazy: its large
WebAssembly runtime loads only when a C++ editor is active and shuts down after
five idle minutes. Once every engine and editor session is idle, the offscreen
engine container also closes and is recreated on demand. C++ sessions can use
significant memory while clangd is running.

Requires Chrome 116 or newer; Java requires Chrome 137 or newer. v1 supports
Monaco editors on leetcode.com. CodeMirror, leetcode.cn, Firefox, and Edge are not supported.

LeetSense is an independent project and is not affiliated with or endorsed by
LeetCode.

## URLs

- Homepage: https://leetsense.dev
- Privacy policy: https://leetsense.dev/privacy
- Support: https://leetsense.dev

The domain did not resolve from the release environment on 2026-07-16. Do not
submit the listing until the homepage and `/privacy` both load publicly for a
signed-out visitor and display the current policy.

## Required listing assets

| File | Content | Status |
|---|---|---|
| `assets/screenshots/01-context-aware-completions.png` | 1280×800 C++ member-aware completions | Draft — replace with production-Chrome capture |
| `assets/screenshots/02-fix-errors-as-you-type.png` | 1280×800 TypeScript inline diagnostics | Draft — replace with production-Chrome capture |
| `assets/screenshots/03-four-language-support.png` | 1280×800 supported-language overview | Draft — replace with production-Chrome capture |
| `assets/screenshots/04-lsp-status-dark.png` | 1280×800 Python/C++ lifecycle status in dark theme | Pending production-Chrome capture |
| `assets/screenshots/05-lsp-status-light.png` | 1280×800 Python/C++ lifecycle status in light theme | Pending production-Chrome capture |
| `assets/promo-small.png` | 440×280 branded promo tile | Prepared from `promo-small.svg` |

The checked-in PNGs are presentation drafts, not submission evidence. Replace
all screenshot rows with real captures from the accepted v1.2.0 archive before
upload; the lifecycle-status pair must cover both LeetCode themes.
