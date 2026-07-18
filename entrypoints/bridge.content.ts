import {
  BRIDGE_CHANNEL,
  ENGINE_PORT_NAME,
  isBridgeRequest,
  isEngineDiagnosticsPush,
  isEngineResponse,
  isEngineStatusPush,
  type BridgeRequest,
  type BridgeResponse,
  type DiagnosticsParams,
  type EngineRequest,
  type EngineStatusPush,
  type EnsureOffscreenResponse,
} from '../utils/protocol';
import { performanceLog } from '../lib/observability/performance-log';
import { BridgeReconnectPolicy } from '../lib/bridge/reconnect-policy';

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
    const reconnectPolicy = new BridgeReconnectPolicy(MAX_RECONNECT_ATTEMPTS);
    let stopped = false;
    const outstandingRequests = new Map<
      string,
      { method: string; startedAt: number }
    >();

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

    function pushStatus(frame: EngineStatusPush): void {
      window.postMessage(
        {
          channel: BRIDGE_CHANNEL,
          direction: 'FROM_EXTENSION',
          ...frame,
        },
        location.origin,
      );
    }

    function failOutstanding(error: string): void {
      for (const [requestId, request] of outstandingRequests) {
        performanceLog('debug', 'bridge.request.complete', {
          method: request.method,
          durationMs: Math.round(performance.now() - request.startedAt),
          outcome: 'connection-closed',
        });
        respond({
          channel: BRIDGE_CHANNEL,
          direction: 'FROM_EXTENSION',
          requestId,
          error,
        });
      }
      outstandingRequests.clear();
    }

    async function openPort(): Promise<ReturnType<typeof browser.runtime.connect>> {
      if (!extensionIsAlive()) throw new Error('Extension context invalidated');

      const startedAt = performance.now();
      performanceLog('info', 'bridge.connect.started', {
        attempt: reconnectPolicy.attemptCount,
      });

      const result = (await browser.runtime.sendMessage({
        type: 'ENSURE_OFFSCREEN',
      })) as EnsureOffscreenResponse | undefined;

      if (!result?.ok) {
        performanceLog('error', 'bridge.connect.failed', {
          attempt: reconnectPolicy.attemptCount,
          durationMs: Math.round(performance.now() - startedAt),
          outcome: 'ensure-failed',
        });
        throw new Error(result?.error ?? 'Unable to create offscreen engine host');
      }
      if (!extensionIsAlive()) throw new Error('Extension context invalidated');

      const nextPort = browser.runtime.connect({ name: ENGINE_PORT_NAME });
      nextPort.onMessage.addListener((frame: unknown) => {
        if (isEngineDiagnosticsPush(frame)) {
          pushDiagnostics(frame.params);
          return;
        }
        if (isEngineStatusPush(frame)) {
          pushStatus(frame);
          return;
        }
        if (!isEngineResponse(frame)) return;

        const request = outstandingRequests.get(frame.id);
        reconnectPolicy.recordResponse();
        outstandingRequests.delete(frame.id);
        if (request) {
          performanceLog('debug', 'bridge.request.complete', {
            method: request.method,
            durationMs: Math.round(performance.now() - request.startedAt),
            outcome: frame.error === undefined ? 'ok' : 'error',
          });
        }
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

        performanceLog('warn', 'bridge.disconnected', {
          attempt: reconnectPolicy.attemptCount,
          outcome: extensionIsAlive() ? 'recoverable' : 'context-invalid',
        });

        if (
          !extensionIsAlive() ||
          reconnectScheduled
        ) {
          return;
        }
        const reconnectAttempt = reconnectPolicy.takeAutomaticAttempt();
        if (reconnectAttempt === undefined) return;
        reconnectScheduled = true;
        performanceLog('info', 'bridge.reconnect.scheduled', {
          attempt: reconnectAttempt,
        });
        ctx.setTimeout(() => {
          reconnectScheduled = false;
          if (extensionIsAlive() && !port) void getPort().catch(() => {});
        }, RECONNECT_DELAY_MS);
      });

      port = nextPort;
      performanceLog('info', 'bridge.connect.ready', {
        attempt: reconnectPolicy.attemptCount,
        durationMs: Math.round(performance.now() - startedAt),
      });
      return nextPort;
    }

    function getPort(): Promise<ReturnType<typeof browser.runtime.connect>> {
      if (port) return Promise.resolve(port);
      // Automatic retries are bounded, but every later user action is allowed
      // to recreate the offscreen host and establish a fresh Port.
      reconnectPolicy.allowDemandConnection();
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
        if (outstandingRequests.size >= MAX_OUTSTANDING_REQUESTS) {
          respond({
            channel: BRIDGE_CHANNEL,
            direction: 'FROM_EXTENSION',
            requestId: request.requestId,
            error: 'Too many outstanding language requests',
          });
          return;
        }
        if (outstandingRequests.has(request.requestId)) {
          respond({
            channel: BRIDGE_CHANNEL,
            direction: 'FROM_EXTENSION',
            requestId: request.requestId,
            error: 'Duplicate language request id',
          });
          return;
        }
        outstandingRequests.set(request.requestId, {
          method: request.type,
          startedAt: performance.now(),
        });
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
        const pending = outstandingRequests.get(request.requestId);
        outstandingRequests.delete(request.requestId);
        if (pending) {
          performanceLog('debug', 'bridge.request.complete', {
            method: pending.method,
            durationMs: Math.round(performance.now() - pending.startedAt),
            outcome: 'connect-failed',
            errorName: error instanceof Error ? error.name : 'Error',
          });
        }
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
