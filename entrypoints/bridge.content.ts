import {
  BRIDGE_CHANNEL,
  ENGINE_PORT_NAME,
  isBridgeRequest,
  isEngineDiagnosticsPush,
  isEngineResponse,
  type BridgeRequest,
  type BridgeResponse,
  type DiagnosticsParams,
  type EngineRequest,
  type EnsureOffscreenResponse,
} from '../utils/protocol';

const RECONNECT_DELAY_MS = 100;
const MAX_RECONNECT_ATTEMPTS = 1;
const MAX_OUTSTANDING_REQUESTS = 16;

export default defineContentScript({
  matches: ['https://leetcode.com/problems/*'],
  runAt: 'document_start',
  world: 'ISOLATED',
  main(ctx) {
    let port: ReturnType<typeof browser.runtime.connect> | undefined;
    let connection: Promise<ReturnType<typeof browser.runtime.connect>> | undefined;
    let forwarding = Promise.resolve();
    let reconnectScheduled = false;
    let reconnectAttempts = 0;
    let stopped = false;
    const outstandingRequestIds = new Set<string>();

    function extensionIsAlive(): boolean {
      if (stopped || !ctx.isValid) return false;
      try {
        return Boolean(browser.runtime.id);
      } catch {
        return false;
      }
    }

    function respond(response: BridgeResponse): void {
      window.postMessage(response, location.origin);
    }

    function pushDiagnostics(params: DiagnosticsParams): void {
      window.postMessage(
        {
          channel: BRIDGE_CHANNEL,
          direction: 'FROM_EXTENSION',
          type: 'DIAGNOSTICS',
          payload: params,
        },
        location.origin,
      );
    }

    function failOutstanding(error: string): void {
      for (const requestId of outstandingRequestIds) {
        respond({
          channel: BRIDGE_CHANNEL,
          direction: 'FROM_EXTENSION',
          requestId,
          error,
        });
      }
      outstandingRequestIds.clear();
    }

    async function openPort(): Promise<ReturnType<typeof browser.runtime.connect>> {
      if (!extensionIsAlive()) throw new Error('Extension context invalidated');

      const result = (await browser.runtime.sendMessage({
        type: 'ENSURE_OFFSCREEN',
      })) as EnsureOffscreenResponse | undefined;

      if (!result?.ok) {
        throw new Error(result?.error ?? 'Unable to create offscreen engine host');
      }
      if (!extensionIsAlive()) throw new Error('Extension context invalidated');

      const nextPort = browser.runtime.connect({ name: ENGINE_PORT_NAME });
      nextPort.onMessage.addListener((frame: unknown) => {
        if (isEngineDiagnosticsPush(frame)) {
          pushDiagnostics(frame.params);
          return;
        }
        if (!isEngineResponse(frame)) return;

        reconnectAttempts = 0;
        outstandingRequestIds.delete(frame.id);
        respond({
          channel: BRIDGE_CHANNEL,
          direction: 'FROM_EXTENSION',
          requestId: frame.id,
          ...(frame.result !== undefined ? { response: frame.result } : {}),
          ...(frame.error !== undefined ? { error: frame.error } : {}),
        });
      });
      nextPort.onDisconnect.addListener(() => {
        try {
          void browser.runtime.lastError;
        } catch {
          // The extension context was invalidated.
        }
        if (port === nextPort) port = undefined;
        connection = undefined;
        failOutstanding('Engine connection closed');

        if (
          !extensionIsAlive() ||
          reconnectScheduled ||
          reconnectAttempts >= MAX_RECONNECT_ATTEMPTS
        ) {
          return;
        }
        reconnectAttempts += 1;
        reconnectScheduled = true;
        ctx.setTimeout(() => {
          reconnectScheduled = false;
          if (extensionIsAlive() && !port) void getPort().catch(() => {});
        }, RECONNECT_DELAY_MS);
      });

      port = nextPort;
      return nextPort;
    }

    function getPort(): Promise<ReturnType<typeof browser.runtime.connect>> {
      if (port) return Promise.resolve(port);
      if (!connection) {
        connection = openPort().finally(() => {
          connection = undefined;
        });
      }
      return connection;
    }

    async function forwardRequest(request: BridgeRequest): Promise<void> {
      if (!extensionIsAlive()) {
        if ('requestId' in request) {
          respond({
            channel: BRIDGE_CHANNEL,
            direction: 'FROM_EXTENSION',
            requestId: request.requestId,
            error: 'Extension context invalidated',
          });
        }
        return;
      }

      if (request.type === 'PING') {
        respond({
          channel: BRIDGE_CHANNEL,
          direction: 'FROM_EXTENSION',
          requestId: request.requestId,
          pong: true,
        });
        return;
      }

      if (request.type !== 'DOC_SYNC') {
        if (outstandingRequestIds.size >= MAX_OUTSTANDING_REQUESTS) {
          respond({
            channel: BRIDGE_CHANNEL,
            direction: 'FROM_EXTENSION',
            requestId: request.requestId,
            error: 'Too many outstanding language requests',
          });
          return;
        }
        if (outstandingRequestIds.has(request.requestId)) {
          respond({
            channel: BRIDGE_CHANNEL,
            direction: 'FROM_EXTENSION',
            requestId: request.requestId,
            error: 'Duplicate language request id',
          });
          return;
        }
        outstandingRequestIds.add(request.requestId);
      }

      try {
        const enginePort = await getPort();
        let frame: EngineRequest;
        if (request.type === 'DOC_SYNC') {
          const { language, text, version } = request.payload;
          frame = { language, method: 'docSync', params: { text, version } };
        } else {
          const { language, line, character } = request.payload;
          frame = {
            id: request.requestId,
            language,
            method:
              request.type === 'COMPLETION'
                ? 'completion'
                : request.type === 'HOVER'
                  ? 'hover'
                  : 'signatureHelp',
            params: { line, character },
          };
        }
        enginePort.postMessage(frame);
      } catch (error) {
        if (request.type === 'DOC_SYNC') return;
        outstandingRequestIds.delete(request.requestId);
        if (!extensionIsAlive()) return;
        respond({
          channel: BRIDGE_CHANNEL,
          direction: 'FROM_EXTENSION',
          requestId: request.requestId,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }

    const handleWindowMessage = (event: MessageEvent<unknown>) => {
      if (event.source !== window || !isBridgeRequest(event.data)) return;
      const request = event.data;
      forwarding = forwarding
        .then(() => forwardRequest(request))
        .catch(() => {
          // An individual request failure is returned to the page when possible.
        });
    };
    ctx.addEventListener(window, 'message', handleWindowMessage);

    ctx.onInvalidated(() => {
      stopped = true;
      reconnectScheduled = false;
      failOutstanding('Extension context invalidated');
      try {
        port?.disconnect();
      } catch {
        // The extension context is already gone.
      }
      port = undefined;
      connection = undefined;
    });
  },
});
