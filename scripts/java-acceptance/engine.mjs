import { isEngineResponse } from '../../utils/protocol.ts';
import { createJavaEngine } from '../../lib/engines/java/java-engine.ts';
import { positionAt } from '../../lib/engines/java/text-positions.ts';

const artifacts = new URL('../../public/javac/', import.meta.url);

export async function loadJavaEngine() {
  const { load } = await import(new URL('runtime.js', artifacts).href);
  const { exports } = await load(
    await Deno.readFile(new URL('compiler.wasm', artifacts)),
  );
  const classLibrary = await Deno.readFile(
    new URL('class-library.bin', artifacts),
  );
  return createJavaEngine(exports, classLibrary.buffer);
}

export function askAt(engine, method, text, offset) {
  const result = engine.feature(method, text, positionAt(text, offset));
  if (!isEngineResponse({ id: 'acceptance', result })) {
    throw new Error(`${method} result violates the protocol`);
  }
  return result;
}
