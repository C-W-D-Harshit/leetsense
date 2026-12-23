# Chrome Web Store Reviewer Notes — v1.3.0

## Single purpose

LeetSense adds IntelliSense to LeetCode's code editor.

## Test instructions

1. Install the extension and open any problem at
   `https://leetcode.com/problems/*`.
2. Select Python 3, Java, JavaScript/TypeScript, or C++ in LeetCode's language menu.
3. Type after a value or open a function call to observe completions/signature
   help; hover a symbol for documentation; enter an obvious wrong type for a
   diagnostic.
4. Python, Java, and C++ show `Starting…` and then persistent `Ready` immediately to
   the right of LeetCode's `Saved` state. JavaScript and TypeScript use the
   page's native service and intentionally show no engine indicator.
5. The toolbar popup is informational. There is intentionally no settings or
   options page.

## Permission justification

`offscreen` is the only extension permission. It creates the extension-owned
offscreen document where the packaged Python, Java, and C++ workers run. No host,
tabs, storage, scripting, network, or optional permissions are requested.

The content scripts are statically limited to
`https://leetcode.com/problems/*`. One runs in the MAIN world because Monaco is
a page-owned JavaScript object; an isolated bridge relays typed protocol frames
to the offscreen language engines.

## Large binary and provenance

The approximately 90 MB `clangd.wasm` file is a locally packaged LLVM clangd
18.1.2 language server, not opaque application data or remote code.

- TypeFox source image:
  `ghcr.io/typefox/monaco-languageclient/clangd-wasm-build`
- Image digest:
  `sha256:751a6b12c5637f3e5043229cb4cbeb42deffef88f331be9716206fddb7057de`
- TypeFox source revision:
  `d23725b88de0460fdb7b360bfe823ec850a1505a`
- LLVM tag / commit: `llvmorg-18.1.2` /
  `26a1d6601d727a96f4301d0d8647b5a42760ae0c`
- `clangd.wasm` SHA-256:
  `6ab3801712c12703855afec9a71e24f93a2011c607ae0758d901650cde8989d6`
- Clang resource pack SHA-256:
  `cdf7b51f2d750c45724eca2710dd4dbd02da83745f0a3b505f77cf5dfd0ca803`

The resource pack contains 229 matching files from `clang/lib/Headers`; its
deterministic builder is included at `scripts/build-clang-resource-pack.mjs`.

Java uses `javac/compiler.wasm`, OpenJDK's `javac` compiled to WebAssembly by
TeaVM. It only analyzes code; it never runs the user's program. The sources and
pinned build script are in `java-engine/`. `javac/function-stubs.js` holds
prebuilt versions of the functions TeaVM would otherwise create with
`new Function`, so the extension needs no `unsafe-eval`.

Python uses `browser-basedpyright@1.39.9`, published from
https://github.com/detachhead/basedpyright. The exact npm worker is copied into
the package at build time.

## Remote-code and data statement

All executable code, language-engine workers, WebAssembly, and header resources
are packaged in the extension. LeetSense does not fetch or execute remote code,
make remote requests, collect data, or transmit editor contents. Standard WXT
production bundling/minification is used; no intentional obfuscation is used.

`THIRD_PARTY_NOTICES.md`, the full LLVM/TypeFox/OpenJDK/TeaVM license texts, and a generated
license file for every production npm dependency are included in the submitted
archive.
