# Chrome Web Store Listing — v1.0.0

## Identity

- **Name:** LeetSense: VS Code-like IntelliSense for LeetCode
- **Category:** Developer Tools
- **Language:** English
- **Single purpose:** Adds local IntelliSense to LeetCode's code editor.
- **Short description (115/132 characters):** Local IntelliSense for LeetCode with Python, JavaScript, TypeScript, and C++ support. All analysis stays on-device.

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
| `assets/01-python-completions.png` | 1280×800 real problem, typed Python completions | Blocked: production Chrome unavailable |
| `assets/02-cpp-completions.png` | 1280×800 real problem, semantic STL completions | Blocked: production Chrome unavailable |
| `assets/03-hover-signature.png` | 1280×800 hover and signature help | Blocked: production Chrome unavailable |
| `assets/04-diagnostics.png` | 1280×800 aligned diagnostic squiggle | Blocked: production Chrome unavailable |
| `assets/promo-small.png` | 440×280 branded promo tile | Prepared from `promo-small.svg` |

Screenshots must show the final unpacked v1.0.0 build in production Chrome and
must not be replaced with mockups.
