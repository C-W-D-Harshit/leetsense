# LeetSense Third-Party Notices

LeetSense bundles the following third-party software. The extension package
contains the complete license texts referenced below, including a generated
inventory and license file for every production npm dependency under
`licenses/npm/`.

## clangd and Clang resource headers

- Components: `clangd.wasm`, its Emscripten loader/worker, and the matching
  Clang 18 resource-header pack.
- Upstream: LLVM Project 18.1.2 (`llvmorg-18.1.2`, commit
  `26a1d6601d727a96f4301d0d8647b5a42760ae0c`).
- License: Apache License 2.0 with LLVM Exceptions. Legacy and component-specific
  notices are reproduced in `licenses/LLVM-LICENSE.txt`.

## TypeFox clangd WebAssembly build

- Components: build scripts and packaged artifacts sourced from the TypeFox
  `monaco-languageclient` clangd WASM build at revision
  `d23725b88de0460fdb7b360bfe823ec850a1505a`.
- Source image: `ghcr.io/typefox/monaco-languageclient/clangd-wasm-build`, digest
  `sha256:751a6b12c5637f3e5043229cb4cbeb42deffef88f331be9716206fddb7057de`.
- License: MIT. Full text: `licenses/TypeFox-LICENSE.txt`.

## OpenJDK Java compiler and class signatures

- Components: the `javac` compiler inside `javac/compiler.wasm`, and the public
  `java.base` API signatures in `javac/class-library.bin`.
- Compiler source: https://github.com/openjdk/jdk25u at commit
  `6c48f4ed707bf0b15f9b6098de30db8aae6fa40f`.
- Signature source: Eclipse Temurin 25.0.5.1+2, built from
  https://github.com/adoptium/jdk25u at commit `1513e3f76ff3`.
- License: GNU General Public License v2 with the Classpath Exception. Full
  text: `licenses/OpenJDK-LICENSE.txt`.
- Corresponding source: the commits above together with `java-engine/` in
  https://github.com/C-W-D-Harshit/leetsense, which contains LeetSense's own
  compiler front end and the build script that produces these files.

## TeaVM and teavm-javac

- Components: the WebAssembly runtime and class library compiled into
  `javac/compiler.wasm`, `javac/runtime.js`, and `javac/function-stubs.js`.
- Upstream: https://github.com/konsoletyper/teavm 0.17.0 and
  https://github.com/konsoletyper/teavm-javac at commit
  `b89345ad7448692ca06fc5e77dfef96eccdbea88`.
- License: Apache License 2.0. Full text: `licenses/TeaVM-LICENSE.txt`.

## browser-basedpyright

- Component: `browser-basedpyright@1.39.9`, including its packaged Pyright
  browser worker.
- Upstream: https://github.com/detachhead/basedpyright
- Lineage: basedpyright's browser build was adapted from the
  micro:bit Educational Foundation's browser-oriented Pyright fork; Pyright is
  Copyright Microsoft Corporation.
- License: MIT. The exact license distributed by the npm package is copied to
  `licenses/npm/browser-basedpyright@1.39.9-LICENSE.txt`.

## VS Code language-server libraries and npm runtime dependencies

LeetSense directly uses `vscode-jsonrpc@9.0.1` and
`vscode-languageserver-protocol@3.18.2`, both under the MIT License and
Copyright Microsoft Corporation. Their transitive runtime dependencies are
bundled through the Pyright worker. A versioned inventory and each package's
verbatim license file are in `licenses/npm/INDEX.md` and adjacent files.

This notice is informational and does not alter any third-party license.
