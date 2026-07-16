/// <reference lib="webworker" />

import { loadClangResourceHeaders } from './resource-pack';

interface BootMessage {
  type: 'boot';
  clangdJsUrl: string;
  wasmUrl: string;
  pthreadWorkerUrl: string;
  resourcePackUrl: string;
}

interface SendMessage {
  type: 'send';
  message: Record<string, unknown>;
}

interface ClangdModule {
  FS: {
    mkdirTree(path: string): void;
    writeFile(path: string, data: Uint8Array | string): void;
  };
  PThread: { terminateAllThreads(): void };
  callMain(args: string[]): void;
}

type ClangdFactory = (options: Record<string, unknown>) => Promise<ClangdModule>;

const scope = self as unknown as DedicatedWorkerGlobalScope;
const encoder = new TextEncoder();
const decoder = new TextDecoder();
const stdinChunks: string[] = [];
const currentChunk: Array<number | null> = [];
let resolveStdinReady: () => void = () => {};
let stdoutBuffer: number[] = [];
let stderrLine = '';
let clangd: ClangdModule | undefined;

scope.onmessage = (event: MessageEvent<BootMessage | SendMessage>) => {
  if (event.data.type === 'boot') {
    void boot(event.data).catch(reportCrash);
  } else {
    send(event.data.message);
  }
};

function stdin(): number | null {
  if (currentChunk.length === 0) {
    const next = stdinChunks.shift();
    if (next === undefined) return null;
    currentChunk.push(...encoder.encode(next), null);
  }
  return currentChunk.shift() ?? null;
}

async function stdinReady(): Promise<void> {
  if (stdinChunks.length === 0) {
    await new Promise<void>((resolve) => {
      resolveStdinReady = resolve;
    });
  }
}

function send(message: Record<string, unknown>): void {
  const body = JSON.stringify(message).replace(/[\u007F-\uFFFF]/g, (char) =>
    `\\u${char.codePointAt(0)?.toString(16).padStart(4, '0')}`,
  );
  stdinChunks.push(
    `Content-Length: ${encoder.encode(body).byteLength}\r\n`,
    '\r\n',
    body,
  );
  resolveStdinReady();
}

function stdout(charCode: number): void {
  if (charCode === 123 && stdoutBuffer.length === 0) stdoutBuffer.push(charCode);
  else if (stdoutBuffer.length > 0) stdoutBuffer.push(charCode);
  else return;

  try {
    const message = JSON.parse(
      decoder.decode(new Uint8Array(stdoutBuffer)),
    ) as Record<string, unknown>;
    stdoutBuffer = [];
    scope.postMessage({ type: 'lsp', message });
  } catch (error) {
    if (!(error instanceof SyntaxError)) reportCrash(error);
  }
}

function stderr(charCode: number): void {
  if (charCode === 10) {
    if (stderrLine) console.debug(`[clangd] ${stderrLine}`);
    stderrLine = '';
  } else {
    stderrLine += String.fromCharCode(charCode);
  }
}

async function boot(message: BootMessage): Promise<void> {
  const wasmResponse = await fetch(message.wasmUrl);
  if (!wasmResponse.ok) throw new Error(`Unable to load clangd.wasm (${wasmResponse.status})`);
  const wasmBinary = await wasmResponse.arrayBuffer();
  const imported = (await import(/* @vite-ignore */ message.clangdJsUrl)) as {
    default: ClangdFactory;
  };
  clangd = await imported.default({
    thisProgram: '/usr/bin/clangd',
    wasmBinary,
    locateFile(path: string) {
      if (path.endsWith('.worker.mjs')) return message.pthreadWorkerUrl;
      return new URL(path, message.clangdJsUrl).href;
    },
    stdin,
    stdinReady,
    stdout,
    stderr,
    onAbort: reportCrash,
  });

  await loadClangResourceHeaders(clangd.FS, message.resourcePackUrl);
  clangd.FS.mkdirTree('/src');
  clangd.FS.writeFile('/src/warmup.cpp', '');
  clangd.FS.writeFile(
    '/src/.clangd',
    JSON.stringify({
      CompileFlags: {
        Add: [
          '-xc++',
          '-std=c++2b',
          '--target=wasm32-wasi',
          '-isystem/usr/include/c++/v1',
          '-isystem/usr/include/wasm32-wasi/c++/v1',
          '-isystem/usr/include',
          '-isystem/usr/include/wasm32-wasi',
          '-resource-dir=/lib/clang/18',
        ],
      },
    }),
  );
  clangd.callMain(['--log=error']);
  scope.postMessage({ type: 'ready' });
}

function reportCrash(reason: unknown): void {
  const error = reason instanceof Error ? reason : new Error(String(reason));
  scope.postMessage({ type: 'crash', error: error.message });
  clangd?.PThread.terminateAllThreads();
}

export {};
