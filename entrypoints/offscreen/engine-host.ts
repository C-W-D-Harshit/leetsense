import {
  ENGINE_PORT_NAME,
  isEngineRequest,
} from '../../utils/protocol';
import {
  PyrightClient,
  diagnosticsToProtocol,
} from '../../lib/engines/python/pyright-client';
import {
  ClangdClient,
  clangdDiagnosticsToProtocol,
} from '../../lib/engines/cpp/clangd-client';
import { LanguageEngineBackend } from '../../lib/engines/shared/engine-backend';

const ENGINE_IDLE_TIMEOUT_MS = 5 * 60_000;

class EngineRouter {
  private readonly python = new LanguageEngineBackend<PyrightClient>({
    language: 'python3',
    extension: 'py',
    eager: false,
    idleTimeoutMs: ENGINE_IDLE_TIMEOUT_MS,
    createClient: (callbacks) => PyrightClient.create(callbacks),
    mapDiagnostics: diagnosticsToProtocol,
  });
  private readonly cpp = new LanguageEngineBackend<ClangdClient>({
    language: 'cpp',
    extension: 'cpp',
    eager: false,
    idleTimeoutMs: ENGINE_IDLE_TIMEOUT_MS,
    createClient: (callbacks) => ClangdClient.create(callbacks),
    mapDiagnostics: clangdDiagnosticsToProtocol,
  });

  connect(port: Browser.runtime.Port): void {
    port.onMessage.addListener((frame: unknown) => {
      if (!isEngineRequest(frame)) return;
      const backend = frame.language === 'cpp' ? this.cpp : this.python;
      const other = frame.language === 'cpp' ? this.python : this.cpp;
      if (frame.method === 'docSync') {
        other.release(port);
        backend.handleSync(port, frame.params);
      } else {
        backend.handleFeature(port, frame);
      }
    });
    port.onDisconnect.addListener(() => {
      this.python.release(port);
      this.cpp.release(port);
    });
  }
}

export function startEngineHost(): void {
  const router = new EngineRouter();
  browser.runtime.onConnect.addListener((port) => {
    if (port.name === ENGINE_PORT_NAME) router.connect(port);
  });
}
