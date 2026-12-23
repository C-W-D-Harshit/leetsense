/// <reference lib="webworker" />

import {
  createJavaEngine,
  type JavaEngine,
  type JavaEngineRuntime,
} from './java-engine';
import type {
  JavaBootRequest,
  JavaWorkerRequest,
  JavaWorkerResponse,
  JavaWorkerResult,
} from './java-worker-protocol';

const scope = self as unknown as DedicatedWorkerGlobalScope;
let engine: JavaEngine | undefined;

scope.onmessage = async ({ data }: MessageEvent<JavaWorkerRequest>) => {
  try {
    respond({ id: data.id, result: await run(data) });
  } catch (error) {
    respond({
      id: data.id,
      error: error instanceof Error ? error.message : String(error),
    });
  }
};

async function run(request: JavaWorkerRequest): Promise<JavaWorkerResult> {
  if (request.type === 'boot') {
    engine = await boot(request);
    return null;
  }
  if (!engine) throw new Error('Java engine has not booted');
  return request.type === 'diagnostics'
    ? engine.diagnostics(request.text)
    : engine.feature(request.method, request.text, request.position);
}

async function boot(request: JavaBootRequest): Promise<JavaEngine> {
  const [runtime, classLibrary] = await Promise.all([
    import(/* @vite-ignore */ request.runtimeUrl) as Promise<JavaEngineRuntime>,
    fetch(request.classLibraryUrl).then((response) => response.arrayBuffer()),
  ]);
  const { exports } = await runtime.load(request.wasmUrl);
  return createJavaEngine(exports, classLibrary);
}

function respond(response: JavaWorkerResponse): void {
  scope.postMessage(response);
}

export {};
