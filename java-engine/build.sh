#!/usr/bin/env bash
set -euo pipefail

TEAVM_JAVAC_COMMIT=b89345ad7448692ca06fc5e77dfef96eccdbea88
JDK_VERSION=25.0.5.1

: "${JAVA_HOME:?Set JAVA_HOME to Temurin JDK $JDK_VERSION}"
grep -q "JAVA_VERSION=\"$JDK_VERSION\"" "$JAVA_HOME/release" || {
  echo "Temurin JDK $JDK_VERSION is required" >&2
  exit 1
}

source_directory=$(cd "$(dirname "$0")" && pwd)
output_directory="$source_directory/../public/javac"
work_directory=${JAVA_ENGINE_WORK_DIRECTORY:-$(mktemp -d)}
upstream="$work_directory/teavm-javac"

if [ ! -d "$upstream" ]; then
  git clone --quiet https://github.com/konsoletyper/teavm-javac.git "$upstream"
fi
git -C "$upstream" checkout --quiet "$TEAVM_JAVAC_COMMIT"
cp "$source_directory"/src/org/teavm/javac/*.java "$upstream/compiler/src/main/java/org/teavm/javac/"
(cd "$upstream" && ./gradlew --quiet --max-workers=6 \
  --init-script "$source_directory/maven-central-mirror.init.gradle" :compiler:buildWasmGC)

mkdir -p "$output_directory"
generated="$upstream/compiler/build/generated/teavm/wasm-gc"
cp "$generated/compiler.wasm" "$output_directory/"
"$JAVA_HOME/bin/java" "$source_directory/ClassLibraryBuilder.java" "$output_directory/class-library.bin"
deno run --no-remote --allow-read --allow-write="$output_directory" "$source_directory/record-function-stubs.mjs" \
  "$generated/compiler.wasm-runtime.js" "$generated/compiler.wasm" "$output_directory/class-library.bin" "$output_directory"
(cd "$output_directory" && { command -v sha256sum >/dev/null && sha256sum ./* || shasum -a 256 ./*; })
