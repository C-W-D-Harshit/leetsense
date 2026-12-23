import {
  ENGINE_LANGUAGE_IDS,
  engineLanguageFor,
  type EngineLanguageId,
} from '../../utils/languages';
import type {
  EngineControlAck,
  EngineFeatureRequest,
  EngineRequest,
  LspControlAction,
} from '../../utils/protocol';
import { performanceLog } from '../observability/performance-log';

export interface RoutedLanguageBackend {
  handleSync(
    port: Browser.runtime.Port,
    sync: { text: string; version: number },
  ): void;
  handleFeature(
    port: Browser.runtime.Port,
    request: EngineFeatureRequest,
  ): void;
  control(action: LspControlAction): Promise<void>;
  release(port: Browser.runtime.Port): void;
}

export function routeEngineRequest(
  frame: EngineRequest,
  port: Browser.runtime.Port,
  backends: Record<EngineLanguageId, RoutedLanguageBackend>,
): void {
  const language = engineLanguageFor(frame.language);
  const backend = backends[language];
  if (frame.method === 'docSync') {
    for (const id of ENGINE_LANGUAGE_IDS) {
      if (id !== language) backends[id].release(port);
    }
    backend.handleSync(port, frame.params);
    return;
  }
  if (frame.method !== 'control') {
    backend.handleFeature(port, frame);
    return;
  }

  const startedAt = performance.now();
  performanceLog('info', 'engine.control.requested', {
    language: frame.language,
    action: frame.action,
  });
  void backend.control(frame.action).then(
    () => {
      sendControlAck(port, {
        id: frame.id,
        type: 'CONTROL_ACK',
        language: frame.language,
        action: frame.action,
      });
      performanceLog('info', 'engine.control.completed', {
        language: frame.language,
        action: frame.action,
        durationMs: Math.round(performance.now() - startedAt),
        outcome: 'ok',
      });
    },
    (error: unknown) => {
      sendControlAck(port, {
        id: frame.id,
        type: 'CONTROL_ACK',
        language: frame.language,
        action: frame.action,
        error: boundedError(error),
      });
      performanceLog('warn', 'engine.control.completed', {
        language: frame.language,
        action: frame.action,
        durationMs: Math.round(performance.now() - startedAt),
        outcome: 'error',
        errorName: error instanceof Error ? error.name : 'Error',
      });
    },
  );
}

function sendControlAck(
  port: Browser.runtime.Port,
  frame: EngineControlAck,
): void {
  try {
    port.postMessage(frame);
  } catch {
    // The requesting tab or extension context disappeared.
  }
}

function boundedError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  return message.length <= 240 ? message : `${message.slice(0, 237)}…`;
}
