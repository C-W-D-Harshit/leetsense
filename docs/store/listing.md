# Chrome Web Store Listing — v1.1.0

## Identity

- **Name:** LeetSense: VS Code-like IntelliSense for LeetCode
- **Category:** Developer Tools
- **Language:** English
- **Single purpose:** Adds IntelliSense to LeetCode's code editor.
- **Short description (79/132 characters):** IntelliSense for LeetCode with Python, JavaScript, TypeScript, and C++ support.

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
- JavaScript and TypeScript — LeetCode's bundled TypeScript service
- C++ — clangd 18 WebAssembly with libc++ headers

Private by design:

- All code analysis runs on your device
- No AI or code generation
- No account, analytics, telemetry, advertising, or data collection
- No source code leaves the browser
- No remote code or backend service

LeetSense starts automatically on LeetCode problem pages. Its toolbar popup is
informational, with no configuration screen. The C++ engine is intentionally language-lazy: its large
WebAssembly runtime loads only when a C++ editor is active and shuts down after
five idle minutes. C++ sessions can use significant memory while clangd is
running.

Requires Chrome 116 or newer. v1 supports Monaco editors on leetcode.com.
Java, CodeMirror, leetcode.cn, Firefox, and Edge are not supported.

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
| `assets/screenshots/01-context-aware-completions.png` | 1280×800 C++ member-aware completions | Prepared |
| `assets/screenshots/02-fix-errors-as-you-type.png` | 1280×800 TypeScript inline diagnostics | Prepared |
| `assets/screenshots/03-four-language-support.png` | 1280×800 supported-language overview | Prepared |
| `assets/promo-small.png` | 440×280 branded promo tile | Prepared from `promo-small.svg` |

The final screenshots use real verified feature behavior as their source and
the popup's orange-purple visual system for the store presentation.
