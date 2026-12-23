import type { PublishDiagnosticsParams } from 'vscode-languageserver-protocol';

import {
  MAX_DIAGNOSTICS,
  type DiagnosticsParams,
  type PositionParams,
} from '../../../utils/protocol';
import { createDocumentMapper } from '../shared/document-mapper';
import type {
  ClientCallbacks,
  LanguageClient,
} from '../shared/engine-backend';
import { withEngineRequestTimeout } from '../shared/request-timeout';
import { assertJavaEngineSupported } from './browser-support';
import type {
  JavaDiagnostic,
  JavaEngineResults,
  JavaFeature,
} from './java-engine';
import type {
  JavaBootRequest,
  JavaDiagnosticsRequest,
  JavaFeatureRequest,
  JavaWorkerResponse,
  JavaWorkerResult,
} from './java-worker-protocol';

const BOOT_TIMEOUT_MS = 30_000;
const REQUEST_TIMEOUT_MS = 15_000;

type JavaWorkerRequestBody =
  | Omit<JavaBootRequest, 'id'>
  | Omit<JavaDiagnosticsRequest, 'id'>
  | Omit<JavaFeatureRequest, 'id'>;

interface PendingRequest {
  resolve(result: JavaWorkerResult): void;
  reject(error: Error): void;
}

const mapper = createDocumentMapper({ prelude: '', preludeLineCount: 0 });

export class JavaClient implements LanguageClient {
  private readonly documents = new Map<string, string>();
  private readonly pending = new Map<number, PendingRequest>();
  private readonly worker = new Worker(
    new URL('./java-host.worker.ts', import.meta.url),
    { type: 'module', name: 'LeetSense Java host' },
  );
  private nextRequestId = 1;
  private disposed = false;

  private constructor(private readonly callbacks: ClientCallbacks<JavaClient>) {
    this.worker.onmessage = ({ data }: MessageEvent<JavaWorkerResponse>) => {
      const pending = this.pending.get(data.id);
      if (!pending) return;
      this.pending.delete(data.id);
      if ('error' in data) pending.reject(new Error(data.error));
      else pending.resolve(data.result);
    };
    this.worker.onerror = (event) => {
      const error = new Error(event.message || 'Java worker failed');
      this.rejectPending(error);
      if (!this.disposed) this.callbacks.onCrash(error, this);
    };
  }

  static async create(
    callbacks: ClientCallbacks<JavaClient>,
  ): Promise<JavaClient> {
    assertJavaEngineSupported();
    const client = new JavaClient(callbacks);
    try {
      await client.request(
        {
          type: 'boot',
          runtimeUrl: browser.runtime.getURL('/javac/runtime.js'),
          wasmUrl: browser.runtime.getURL('/javac/compiler.wasm'),
          classLibraryUrl: browser.runtime.getURL('/javac/class-library.bin'),
        },
        BOOT_TIMEOUT_MS,
      );
      return client;
    } catch (error) {
      client.dispose();
      throw error;
    }
  }

  async openDocument(uri: string, text: string, version: number): Promise<void> {
    this.documents.set(uri, text);
    void this.publishDiagnostics(uri, text, version);
  }

  updateDocument(uri: string, text: string, version: number): Promise<void> {
    return this.openDocument(uri, text, version);
  }

  async closeDocument(uri: string): Promise<void> {
    this.documents.delete(uri);
  }

  completion(uri: string, position: PositionParams) {
    return this.feature('completion', uri, position);
  }

  hover(uri: string, position: PositionParams) {
    return this.feature('hover', uri, position);
  }

  signatureHelp(uri: string, position: PositionParams) {
    return this.feature('signatureHelp', uri, position);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.worker.terminate();
    this.rejectPending(new Error('Java engine was disposed'));
  }

  private async feature<F extends JavaFeature>(
    method: F,
    uri: string,
    position: PositionParams,
  ): Promise<JavaEngineResults[F]> {
    const text = this.documents.get(uri);
    if (text === undefined) throw new Error('Java document is not open');
    return (await this.request({
      type: 'feature',
      method,
      text,
      position,
    })) as JavaEngineResults[F];
  }

  private async publishDiagnostics(
    uri: string,
    text: string,
    version: number,
  ): Promise<void> {
    const diagnostics = await this.request({ type: 'diagnostics', text }).catch(
      (error: unknown) => {
        if (!this.disposed) {
          console.error('[LeetSense] java diagnostics failed', error);
        }
        return [];
      },
    );
    if (this.disposed) return;
    this.callbacks.onDiagnostics({
      uri,
      version,
      diagnostics: diagnostics as JavaDiagnostic[],
    });
  }

  private request(
    body: JavaWorkerRequestBody,
    timeoutMs = REQUEST_TIMEOUT_MS,
  ): Promise<JavaWorkerResult> {
    if (this.disposed) {
      return Promise.reject(new Error('Java engine was disposed'));
    }
    const id = this.nextRequestId++;
    const response = new Promise<JavaWorkerResult>((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.worker.postMessage({ ...body, id });
    });
    return withEngineRequestTimeout(
      response,
      timeoutMs,
      'Java',
      body.type === 'feature' ? body.method : body.type,
    ).finally(() => this.pending.delete(id));
  }

  private rejectPending(error: Error): void {
    for (const pending of this.pending.values()) pending.reject(error);
    this.pending.clear();
  }
}

export function javaDiagnosticsToProtocol(
  params: PublishDiagnosticsParams,
  fallbackVersion: number,
): DiagnosticsParams {
  return {
    uriVersion: params.version ?? fallbackVersion,
    markers: params.diagnostics
      .slice(0, MAX_DIAGNOSTICS)
      .map(mapper.diagnosticToMarker)
      .filter((marker) => marker !== null),
  };
}
