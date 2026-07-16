import {
  ENGINE_PORT_NAME,
  isEngineRequest,
  isEngineResponse,
  type EngineFrame,
} from '../../utils/protocol';

export function startEngineHost(): void {
  const worker = new Worker(new URL('./dummy-engine.worker.ts', import.meta.url), {
    type: 'module',
    name: 'leetsense-dummy-engine',
  });
  const requestPorts = new Map<string, Browser.runtime.Port>();
  const portRequestIds = new Map<Browser.runtime.Port, Set<string>>();

  worker.addEventListener('message', (event: MessageEvent<unknown>) => {
    if (!isEngineResponse(event.data)) return;

    const port = requestPorts.get(event.data.id);
    if (!port) return;

    requestPorts.delete(event.data.id);
    portRequestIds.get(port)?.delete(event.data.id);
    try {
      port.postMessage(event.data);
    } catch {
      // The requesting tab or extension context disappeared.
    }
  });

  worker.addEventListener('error', (event) => {
    const error = event.message || 'Dummy engine worker failed';
    for (const [id, port] of requestPorts) {
      try {
        port.postMessage({ id, error } satisfies EngineFrame);
      } catch {
        // The requesting port is already gone.
      }
    }
    requestPorts.clear();
  });

  browser.runtime.onConnect.addListener((port) => {
    if (port.name !== ENGINE_PORT_NAME) return;

    const requestIds = new Set<string>();
    portRequestIds.set(port, requestIds);

    port.onMessage.addListener((frame: unknown) => {
      if (!isEngineRequest(frame)) return;

      requestIds.add(frame.id);
      requestPorts.set(frame.id, port);
      worker.postMessage(frame);
    });

    port.onDisconnect.addListener(() => {
      for (const id of requestIds) {
        if (requestPorts.get(id) === port) requestPorts.delete(id);
      }
      portRequestIds.delete(port);
    });
  });
}
