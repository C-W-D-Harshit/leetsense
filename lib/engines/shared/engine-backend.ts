import type { PublishDiagnosticsParams } from 'vscode-languageserver-protocol';

import type {
  DiagnosticsParams,
  EngineDiagnosticsPush,
  EngineFeatureRequest,
  EngineResponse,
  FeatureResult,
  LanguageId,
} from '../../../utils/protocol';

const DEFAULT_IDLE_TIMEOUT_MS = 5 * 60_000;

type DocumentSync = { text: string; version: number };

export interface LanguageClient {
  openDocument(uri: string, text: string, version: number): Promise<void>;
  updateDocument(uri: string, text: string, version: number): Promise<void>;
  closeDocument(uri: string): Promise<void>;
  completion(uri: string, position: EngineFeatureRequest['params']): Promise<FeatureResult>;
  hover(uri: string, position: EngineFeatureRequest['params']): Promise<FeatureResult>;
  signatureHelp(uri: string, position: EngineFeatureRequest['params']): Promise<FeatureResult>;
  dispose(): void;
}

export interface ClientCallbacks<T extends LanguageClient> {
  onDiagnostics(params: PublishDiagnosticsParams): void;
  onCrash(error: Error, client: T): void;
}

export interface BackendOptions<T extends LanguageClient> {
  language: LanguageId;
  extension: 'py' | 'cpp';
  eager: boolean;
  idleTimeoutMs?: number;
  createClient(callbacks: ClientCallbacks<T>): Promise<T>;
  mapDiagnostics(
    params: PublishDiagnosticsParams,
    fallbackVersion: number,
  ): DiagnosticsParams;
}

interface EngineSession {
  port: Browser.runtime.Port;
  uri: string;
  text: string;
  version: number;
  opened: boolean;
  disconnected: boolean;
  pendingSync?: DocumentSync;
  syncPromise?: Promise<void>;
  syncError?: Error;
}

export class LanguageEngineBackend<T extends LanguageClient> {
  private readonly sessions = new Map<Browser.runtime.Port, EngineSession>();
  private clientPromise: Promise<T> | undefined;
  private client: T | undefined;
  private rebootUsed = false;
  private fatalError: Error | undefined;
  private sessionCounter = 0;
  private generation = 0;
  private idleTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly options: BackendOptions<T>) {
    if (options.eager) this.clientPromise = this.bootClient();
  }

  handleSync(port: Browser.runtime.Port, sync: DocumentSync): void {
    this.queueSync(this.ensureSession(port), sync);
  }

  handleFeature(port: Browser.runtime.Port, request: EngineFeatureRequest): void {
    const session = this.sessions.get(port);
    if (!session) {
      this.send(port, {
        id: request.id,
        error: `${this.options.language} document has not been synchronized`,
      });
      return;
    }
    void this.runFeature(session, request);
  }

  release(port: Browser.runtime.Port): void {
    const session = this.sessions.get(port);
    if (!session) return;
    session.disconnected = true;
    session.pendingSync = undefined;
    this.sessions.delete(port);
    void this.closeSession(session);
    this.scheduleIdleTeardown();
  }

  private ensureSession(port: Browser.runtime.Port): EngineSession {
    const existing = this.sessions.get(port);
    if (existing) return existing;
    if (this.idleTimer) clearTimeout(this.idleTimer);
    this.idleTimer = undefined;
    const sessionId = port.sender?.tab?.id ?? ++this.sessionCounter;
    const session: EngineSession = {
      port,
      uri: `file:///src/tab-${sessionId}.${this.options.extension}`,
      text: '',
      version: 0,
      opened: false,
      disconnected: false,
    };
    this.sessions.set(port, session);
    return session;
  }

  private queueSync(session: EngineSession, sync: DocumentSync): void {
    if (session.disconnected) return;
    const newestVersion = session.pendingSync?.version ?? session.version;
    if (sync.version < newestVersion) return;
    session.pendingSync = sync;
    session.syncError = undefined;
    if (session.syncPromise) return;

    session.syncPromise = Promise.resolve()
      .then(() => this.drainSync(session))
      .catch((error: unknown) => {
        session.syncError = toError(error);
        this.sendDiagnostics(session, {
          uriVersion: session.version,
          markers: [],
        });
        console.error(
          `[LeetSense] ${this.options.language} document sync failed`,
          error,
        );
      })
      .finally(() => {
        session.syncPromise = undefined;
        if (session.pendingSync && !session.disconnected) {
          this.queueSync(session, session.pendingSync);
        }
      });
  }

  private async drainSync(session: EngineSession): Promise<void> {
    while (session.pendingSync && !session.disconnected) {
      const sync = session.pendingSync;
      session.pendingSync = undefined;
      const client = await this.getClient();
      if (session.opened) {
        await client.updateDocument(session.uri, sync.text, sync.version);
      } else {
        await client.openDocument(session.uri, sync.text, sync.version);
        session.opened = true;
      }
      session.text = sync.text;
      session.version = sync.version;
    }
  }

  private async flushSync(session: EngineSession): Promise<void> {
    if (session.pendingSync && !session.syncPromise) {
      this.queueSync(session, session.pendingSync);
    }
    await session.syncPromise;
    if (session.syncError) throw session.syncError;
  }

  private async runFeature(
    session: EngineSession,
    request: EngineFeatureRequest,
  ): Promise<void> {
    try {
      await this.flushSync(session);
      if (!session.opened) throw new Error('Document has not been synchronized');
      const client = await this.getClient();
      const result =
        request.method === 'completion'
          ? await client.completion(session.uri, request.params)
          : request.method === 'hover'
            ? await client.hover(session.uri, request.params)
            : await client.signatureHelp(session.uri, request.params);
      this.send(session.port, { id: request.id, result });
    } catch (error) {
      this.send(session.port, { id: request.id, error: toError(error).message });
    }
  }

  private async closeSession(session: EngineSession): Promise<void> {
    try {
      await session.syncPromise;
      if (session.opened && this.clientPromise) {
        await (await this.clientPromise).closeDocument(session.uri);
      }
    } catch {
      // The engine may already be gone during extension or tab teardown.
    }
  }

  private async bootClient(): Promise<T> {
    const generation = this.generation;
    const startedAt = performance.now();
    const client = await this.options.createClient({
      onDiagnostics: (params) => {
        const session = [...this.sessions.values()].find(
          (candidate) => candidate.uri === params.uri,
        );
        if (!session || session.disconnected) return;
        this.sendDiagnostics(
          session,
          this.options.mapDiagnostics(params, session.version),
        );
      },
      onCrash: (error, crashedClient) => {
        void this.handleCrash(error, crashedClient);
      },
    });
    if (generation !== this.generation) {
      client.dispose();
      throw new Error(`${this.options.language} engine was disposed during boot`);
    }
    this.client = client;
    console.info(
      `[LeetSense] ${this.options.language} ready in ${Math.round(performance.now() - startedAt)} ms`,
    );
    return client;
  }

  private async handleCrash(error: Error, crashedClient: T): Promise<void> {
    if (crashedClient !== this.client && this.client) return;
    crashedClient.dispose();
    this.client = undefined;
    this.clientPromise = undefined;
    for (const session of this.sessions.values()) {
      this.sendDiagnostics(session, {
        uriVersion: session.version,
        markers: [],
      });
    }
    if (
      this.rebootUsed ||
      (this.sessions.size === 0 && !this.options.eager)
    ) {
      this.fatalError = error;
      return;
    }
    this.rebootUsed = true;
    this.clientPromise = this.bootClient();
    try {
      const client = await this.clientPromise;
      for (const session of this.sessions.values()) {
        if (session.opened && !session.disconnected) {
          await client.openDocument(session.uri, session.text, session.version);
        }
      }
    } catch (rebootError) {
      this.fatalError = toError(rebootError);
    }
  }

  private getClient(): Promise<T> {
    if (this.fatalError) return Promise.reject(this.fatalError);
    this.clientPromise ??= this.bootClient();
    return this.clientPromise;
  }

  private scheduleIdleTeardown(): void {
    if (
      this.options.eager ||
      this.sessions.size > 0 ||
      !this.clientPromise ||
      this.idleTimer
    ) {
      return;
    }
    this.idleTimer = setTimeout(() => {
      this.idleTimer = undefined;
      if (this.sessions.size === 0) this.teardown(false);
    }, this.options.idleTimeoutMs ?? DEFAULT_IDLE_TIMEOUT_MS);
  }

  private teardown(clearDiagnostics: boolean): void {
    if (this.idleTimer) clearTimeout(this.idleTimer);
    this.idleTimer = undefined;
    for (const session of this.sessions.values()) {
      session.disconnected = true;
      session.pendingSync = undefined;
      if (clearDiagnostics) {
        this.sendDiagnostics(session, {
          uriVersion: session.version,
          markers: [],
        });
      }
    }
    this.sessions.clear();
    this.generation += 1;
    this.fatalError = undefined;
    const client = this.client;
    const pendingClient = this.clientPromise;
    this.client = undefined;
    this.clientPromise = undefined;
    client?.dispose();
    if (!client) {
      void pendingClient?.then((resolved) => resolved.dispose()).catch(() => {});
    }
  }

  private sendDiagnostics(session: EngineSession, params: DiagnosticsParams): void {
    this.send(session.port, { method: 'diagnostics', params });
  }

  private send(
    port: Browser.runtime.Port,
    frame: EngineResponse | EngineDiagnosticsPush,
  ): void {
    try {
      port.postMessage(frame);
    } catch {
      // The requesting tab or extension context disappeared.
    }
  }
}

function toError(error: unknown): Error {
  return error instanceof Error ? error : new Error(String(error));
}
