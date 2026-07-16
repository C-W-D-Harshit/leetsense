import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PublishDiagnosticsParams } from 'vscode-languageserver-protocol';

import {
  LanguageEngineBackend,
  type ClientCallbacks,
  type LanguageClient,
} from '../lib/engines/shared/engine-backend';
import type { FeatureResult } from '../utils/protocol';

class FakeClient implements LanguageClient {
  readonly opened: string[] = [];
  readonly closed: string[] = [];
  disposed = false;

  constructor(readonly callbacks: ClientCallbacks<FakeClient>) {}

  async openDocument(uri: string): Promise<void> {
    this.opened.push(uri);
  }

  async updateDocument(): Promise<void> {}

  async closeDocument(uri: string): Promise<void> {
    this.closed.push(uri);
  }

  async completion(): Promise<FeatureResult> {
    return { items: [{ label: 'push_back', kind: 2 }] };
  }

  async hover(): Promise<FeatureResult> {
    return { contents: 'vector' };
  }

  async signatureHelp(): Promise<FeatureResult> {
    return { signatures: [{ label: 'push_back(const value_type &)' }] };
  }

  dispose(): void {
    this.disposed = true;
  }
}

afterEach(() => {
  vi.useRealTimers();
});

describe('C++ engine lifecycle', () => {
  it('boots automatically on the first C++ sync and serves the session', async () => {
    const clients: FakeClient[] = [];
    const messages: unknown[] = [];
    const backend = new LanguageEngineBackend<FakeClient>({
      language: 'cpp',
      extension: 'cpp',
      eager: false,
      createClient: async (callbacks) => {
        const client = new FakeClient(callbacks);
        clients.push(client);
        return client;
      },
      mapDiagnostics: (_params: PublishDiagnosticsParams, version) => ({
        uriVersion: version,
        markers: [],
      }),
    });
    const port = fakePort(messages);

    expect(clients).toHaveLength(0);
    backend.handleSync(port, { text: 'vector<int> values;', version: 1 });
    await vi.waitFor(() => expect(clients).toHaveLength(1));
    await vi.waitFor(() => expect(clients[0].opened).toHaveLength(1));

    backend.handleFeature(port, {
      id: 'completion-1',
      language: 'cpp',
      method: 'completion',
      params: { line: 0, character: 19 },
    });
    await vi.waitFor(() =>
      expect(messages).toContainEqual({
        id: 'completion-1',
        result: { items: [{ label: 'push_back', kind: 2 }] },
      }),
    );

  });

  it('releases an idle engine after the configured grace period', async () => {
    vi.useFakeTimers();
    const clients: FakeClient[] = [];
    const backend = new LanguageEngineBackend<FakeClient>({
      language: 'cpp',
      extension: 'cpp',
      eager: false,
      idleTimeoutMs: 250,
      createClient: async (callbacks) => {
        const client = new FakeClient(callbacks);
        clients.push(client);
        return client;
      },
      mapDiagnostics: (_params, version) => ({
        uriVersion: version,
        markers: [],
      }),
    });
    const port = fakePort([]);

    backend.handleSync(port, { text: '', version: 1 });
    await vi.advanceTimersByTimeAsync(0);
    expect(clients).toHaveLength(1);
    backend.release(port);
    await vi.advanceTimersByTimeAsync(249);
    expect(clients[0].disposed).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(clients[0].disposed).toBe(true);
  });
});

describe('engine crash policy', () => {
  it('allows exactly one reboot in an offscreen lifetime', async () => {
    const clients: FakeClient[] = [];
    new LanguageEngineBackend<FakeClient>({
      language: 'python3',
      extension: 'py',
      eager: true,
      createClient: async (callbacks) => {
        const client = new FakeClient(callbacks);
        clients.push(client);
        return client;
      },
      mapDiagnostics: (_params, version) => ({
        uriVersion: version,
        markers: [],
      }),
    });

    await vi.waitFor(() => expect(clients).toHaveLength(1));
    clients[0].callbacks.onCrash(new Error('first crash'), clients[0]);
    await vi.waitFor(() => expect(clients).toHaveLength(2));
    expect(clients[0].disposed).toBe(true);

    clients[1].callbacks.onCrash(new Error('second crash'), clients[1]);
    await Promise.resolve();
    expect(clients).toHaveLength(2);
    expect(clients[1].disposed).toBe(true);
  });
});

function fakePort(messages: unknown[]): Browser.runtime.Port {
  return {
    sender: { tab: { id: 7 } },
    postMessage(message: unknown) {
      messages.push(message);
    },
  } as Browser.runtime.Port;
}
