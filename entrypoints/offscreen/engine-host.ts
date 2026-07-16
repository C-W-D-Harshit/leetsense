import {
  ENGINE_PORT_NAME,
  isEngineRequest,
  type DiagnosticsParams,
  type DocumentSyncParams,
  type EngineDiagnosticsPush,
  type EngineFeatureRequest,
  type EngineResponse,
} from '../../utils/protocol';
import {
  PyrightClient,
  diagnosticsToProtocol,
} from '../../lib/engines/python/pyright-client';

interface PythonSession {
  port: Browser.runtime.Port;
  uri: string;
  text: string;
  version: number;
  opened: boolean;
  disconnected: boolean;
  pendingSync?: DocumentSyncParams;
  syncPromise?: Promise<void>;
  syncError?: Error;
}

class PythonEngineHost {
  private readonly sessions = new Map<Browser.runtime.Port, PythonSession>();
  private clientPromise: Promise<PyrightClient>;
  private rebootUsed = false;
  private fatalError: Error | undefined;
  private sessionCounter = 0;

  constructor() {
    this.clientPromise = this.bootClient();
  }

  connect(port: Browser.runtime.Port): void {
    const tabId = port.sender?.tab?.id;
    const sessionId = tabId ?? ++this.sessionCounter;
    const session: PythonSession = {
      port,
      uri: `file:///src/tab-${sessionId}.py`,
      text: '',
      version: 0,
      opened: false,
      disconnected: false,
    };
    this.sessions.set(port, session);

    port.onMessage.addListener((frame: unknown) => {
      if (!isEngineRequest(frame)) return;

      if (frame.method === 'docSync') {
        this.queueSync(session, frame.params);
        return;
      }

      void this.handleFeatureRequest(session, frame);
    });

    port.onDisconnect.addListener(() => {
      session.disconnected = true;
      session.pendingSync = undefined;
      this.sessions.delete(port);
      void this.closeSession(session);
    });
  }

  private queueSync(session: PythonSession, sync: DocumentSyncParams): void {
    if (session.disconnected) return;
    const newestVersion = session.pendingSync?.version ?? session.version;
    if (sync.version < newestVersion) return;

    session.pendingSync = sync;
    session.syncError = undefined;
    if (!session.syncPromise) {
      session.syncPromise = Promise.resolve()
        .then(() => this.drainSync(session))
        .catch((error: unknown) => {
          session.syncError =
            error instanceof Error ? error : new Error(String(error));
          this.sendDiagnostics(session, {
            uriVersion: session.version,
            markers: [],
          });
          console.error('[LeetSense] document sync failed', error);
        })
        .finally(() => {
          session.syncPromise = undefined;
          if (session.pendingSync && !session.disconnected) {
            this.queueSync(session, session.pendingSync);
          }
        });
    }
  }

  private async drainSync(session: PythonSession): Promise<void> {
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

  private async flushSync(session: PythonSession): Promise<void> {
    if (session.pendingSync && !session.syncPromise) {
      this.queueSync(session, session.pendingSync);
    }
    await session.syncPromise;
    if (session.syncError) throw session.syncError;
  }

  private async handleFeatureRequest(
    session: PythonSession,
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
      this.send(session.port, {
        id: request.id,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  private async closeSession(session: PythonSession): Promise<void> {
    try {
      await session.syncPromise;
      if (session.opened) {
        const client = await this.getClient();
        await client.closeDocument(session.uri);
      }
    } catch {
      // The engine may already be gone during extension or tab teardown.
    }
  }

  private async bootClient(): Promise<PyrightClient> {
    const startedAt = performance.now();
    const client = await PyrightClient.create({
      onDiagnostics: (params) => {
        const session = [...this.sessions.values()].find(
          (candidate) => candidate.uri === params.uri,
        );
        if (!session || session.disconnected) return;
        this.sendDiagnostics(
          session,
          diagnosticsToProtocol(params, session.version),
        );
      },
      onCrash: (error, crashedClient) => {
        void this.handleCrash(error, crashedClient);
      },
    });
    console.info(
      `[LeetSense] basedpyright ready in ${Math.round(performance.now() - startedAt)} ms`,
    );
    return client;
  }

  private async handleCrash(
    error: Error,
    crashedClient: PyrightClient,
  ): Promise<void> {
    crashedClient.dispose();
    for (const session of this.sessions.values()) {
      this.sendDiagnostics(session, {
        uriVersion: session.version,
        markers: [],
      });
    }

    if (this.rebootUsed) {
      this.fatalError = error;
      return;
    }

    this.rebootUsed = true;
    this.clientPromise = this.bootClient();
    try {
      const client = await this.clientPromise;
      for (const session of this.sessions.values()) {
        if (!session.opened || session.disconnected) continue;
        await client.openDocument(session.uri, session.text, session.version);
      }
    } catch (rebootError) {
      this.fatalError =
        rebootError instanceof Error ? rebootError : new Error(String(rebootError));
    }
  }

  private async getClient(): Promise<PyrightClient> {
    if (this.fatalError) throw this.fatalError;
    return this.clientPromise;
  }

  private sendDiagnostics(
    session: PythonSession,
    params: DiagnosticsParams,
  ): void {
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

export function startEngineHost(): void {
  const host = new PythonEngineHost();

  browser.runtime.onConnect.addListener((port) => {
    if (port.name === ENGINE_PORT_NAME) host.connect(port);
  });
}
