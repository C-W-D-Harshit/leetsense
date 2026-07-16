import {
  BRIDGE_CHANNEL,
  isBridgeResponse,
  type BridgeRequest,
  type CompletionParams,
  type CompletionResult,
} from '../utils/protocol';

const MONACO_POLL_INTERVAL_MS = 200;
const MONACO_POLL_LIMIT_MS = 90_000;
const REQUEST_TIMEOUT_MS = 10_000;
const BRIDGE_PING_TIMEOUT_MS = 250;

interface Disposable {
  dispose(): void;
}

interface MonacoPosition {
  lineNumber: number;
  column: number;
}

interface MonacoWord {
  startColumn: number;
  endColumn: number;
}

interface MonacoModel {
  getValue(): string;
  getWordUntilPosition(position: MonacoPosition): MonacoWord;
}

interface MonacoEditor {
  updateOptions(options: Record<string, unknown>): void;
}

type MonacoEditorCreate = (...args: unknown[]) => MonacoEditor;

interface MonacoApi {
  editor: {
    create: MonacoEditorCreate;
    getEditors?: () => MonacoEditor[];
  };
  languages: {
    CompletionItemKind: { Text: number };
    registerCompletionItemProvider(
      languageId: string,
      provider: {
        triggerCharacters: string[];
        provideCompletionItems(
          model: MonacoModel,
          position: MonacoPosition,
        ): Promise<{
          suggestions: Array<{
            label: string;
            kind: number;
            detail: string;
            insertText: string;
            range: {
              startLineNumber: number;
              startColumn: number;
              endLineNumber: number;
              endColumn: number;
            };
          }>;
        }>;
      },
    ): Disposable;
  };
}

interface PendingRequest {
  resolve(result: CompletionResult): void;
  reject(error: Error): void;
  timeoutId: number;
}

interface PendingPing {
  resolve(): void;
  reject(error: Error): void;
  timeoutId: number;
}

declare global {
  interface Window {
    monaco?: MonacoApi;
    __leetsense_cleanup?: () => void;
  }
}

const FORCED_EDITOR_OPTIONS: Record<string, unknown> = {
  quickSuggestions: { other: true, comments: false, strings: false },
  suggestOnTriggerCharacters: true,
  hover: { enabled: true },
  parameterHints: { enabled: true },
};

export default defineContentScript({
  matches: ['https://leetcode.com/problems/*'],
  runAt: 'document_start',
  world: 'MAIN',
  main() {
    if (location.hostname !== 'leetcode.com') return;

    window.__leetsense_cleanup?.();

    let stopped = false;
    let activeMonaco: MonacoApi | undefined;
    let providerDisposable: Disposable | undefined;
    let pollTimer: number | undefined;
    let observer: MutationObserver | undefined;
    let restoreCreate: (() => void) | undefined;
    let restoreMonacoProperty: (() => void) | undefined;
    const restoreEditors = new Set<() => void>();
    const wrappedEditors = new WeakSet<MonacoEditor>();
    const pendingRequests = new Map<string, PendingRequest>();
    const pendingPings = new Map<string, PendingPing>();

    function nextRequestId(): string {
      return globalThis.crypto?.randomUUID?.() ??
        `leetsense-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    }

    function pingBridge(): Promise<void> {
      return new Promise((resolve, reject) => {
        const requestId = nextRequestId();
        const timeoutId = window.setTimeout(() => {
          pendingPings.delete(requestId);
          const error = new Error('LeetSense bridge is unavailable');
          reject(error);
          cleanup();
        }, BRIDGE_PING_TIMEOUT_MS);

        pendingPings.set(requestId, { resolve, reject, timeoutId });
        const request: BridgeRequest = {
          channel: BRIDGE_CHANNEL,
          direction: 'TO_EXTENSION',
          requestId,
          type: 'PING',
        };
        window.postMessage(request, location.origin);
      });
    }

    async function requestCompletion(
      payload: CompletionParams,
    ): Promise<CompletionResult> {
      await pingBridge();

      return new Promise((resolve, reject) => {
        const requestId = nextRequestId();
        const timeoutId = window.setTimeout(() => {
          pendingRequests.delete(requestId);
          reject(new Error('LeetSense completion request timed out'));
        }, REQUEST_TIMEOUT_MS);

        pendingRequests.set(requestId, { resolve, reject, timeoutId });

        const request: BridgeRequest = {
          channel: BRIDGE_CHANNEL,
          direction: 'TO_EXTENSION',
          requestId,
          type: 'COMPLETION',
          payload,
        };
        window.postMessage(request, location.origin);
      });
    }

    function handleBridgeResponse(event: MessageEvent<unknown>): void {
      if (event.source !== window || !isBridgeResponse(event.data)) return;

      const pendingPing = pendingPings.get(event.data.requestId);
      if (pendingPing) {
        pendingPings.delete(event.data.requestId);
        window.clearTimeout(pendingPing.timeoutId);
        if (event.data.pong) {
          pendingPing.resolve();
        } else {
          pendingPing.reject(new Error(event.data.error ?? 'Bridge ping failed'));
          cleanup();
        }
        return;
      }

      const pending = pendingRequests.get(event.data.requestId);
      if (!pending) return;

      pendingRequests.delete(event.data.requestId);
      window.clearTimeout(pending.timeoutId);

      if (event.data.error) {
        pending.reject(new Error(event.data.error));
      } else if (event.data.response) {
        pending.resolve(event.data.response);
      } else {
        pending.reject(new Error('LeetSense returned an empty response'));
      }
    }

    function wrapEditor(editor: MonacoEditor): void {
      if (wrappedEditors.has(editor)) return;
      const currentUpdateOptions = editor.updateOptions;
      if (typeof currentUpdateOptions !== 'function') return;

      function wrappedUpdateOptions(
        this: MonacoEditor,
        options: Record<string, unknown>,
      ): void {
        currentUpdateOptions.call(this, {
          ...options,
          ...FORCED_EDITOR_OPTIONS,
        });
      }

      wrappedEditors.add(editor);
      editor.updateOptions = wrappedUpdateOptions;
      editor.updateOptions(FORCED_EDITOR_OPTIONS);

      const restore = () => {
        if (editor.updateOptions === wrappedUpdateOptions) {
          editor.updateOptions = currentUpdateOptions;
        }
        wrappedEditors.delete(editor);
        restoreEditors.delete(restore);
      };
      restoreEditors.add(restore);
    }

    function registerCompletionProvider(monaco: MonacoApi): Disposable {
      return monaco.languages.registerCompletionItemProvider('python3', {
        triggerCharacters: ['.'],
        async provideCompletionItems(model, position) {
          try {
            const result = await requestCompletion({
              text: model.getValue(),
              line: position.lineNumber - 1,
              character: position.column - 1,
            });
            const word = model.getWordUntilPosition(position);

            return {
              suggestions: result.items.map((item) => ({
                label: item.label,
                kind: monaco.languages.CompletionItemKind.Text,
                detail: item.detail,
                insertText: item.label,
                range: {
                  startLineNumber: position.lineNumber,
                  startColumn: word.startColumn,
                  endLineNumber: position.lineNumber,
                  endColumn: word.endColumn,
                },
              })),
            };
          } catch {
            return { suggestions: [] };
          }
        },
      });
    }

    function activateMonaco(monaco: MonacoApi): void {
      if (stopped || providerDisposable) return;

      for (const editor of monaco.editor.getEditors?.() ?? []) wrapEditor(editor);
      providerDisposable = registerCompletionProvider(monaco);
    }

    function deactivateForCodeMirror(): void {
      providerDisposable?.dispose();
      providerDisposable = undefined;
      for (const restore of [...restoreEditors]) restore();
    }

    function installMonaco(monaco: MonacoApi): void {
      if (activeMonaco === monaco) {
        if (document.querySelector('.monaco-editor')) activateMonaco(monaco);
        return;
      }
      if (
        stopped ||
        typeof monaco.editor?.create !== 'function' ||
        typeof monaco.languages?.registerCompletionItemProvider !== 'function'
      ) {
        return;
      }

      providerDisposable?.dispose();
      providerDisposable = undefined;
      restoreCreate?.();
      for (const restore of [...restoreEditors]) restore();

      activeMonaco = monaco;
      const originalCreate = monaco.editor.create;
      const wrappedCreate: MonacoEditorCreate = (...args) => {
        const editor = originalCreate.apply(monaco.editor, args);
        wrapEditor(editor);
        activateMonaco(monaco);
        return editor;
      };

      monaco.editor.create = wrappedCreate;
      restoreCreate = () => {
        if (monaco.editor.create === wrappedCreate) {
          monaco.editor.create = originalCreate;
        }
      };

      const existingEditors = monaco.editor.getEditors?.() ?? [];
      if (existingEditors.length > 0 || document.querySelector('.monaco-editor')) {
        activateMonaco(monaco);
      }
    }

    function discoverMonaco(): void {
      if (
        document.querySelector('.cm-editor') &&
        !document.querySelector('.monaco-editor')
      ) {
        deactivateForCodeMirror();
        return;
      }

      const candidate = window.monaco;
      if (candidate) installMonaco(candidate);
    }

    function installMonacoTrap(): void {
      const originalDescriptor = Object.getOwnPropertyDescriptor(window, 'monaco');
      let captured = window.monaco;

      try {
        Object.defineProperty(window, 'monaco', {
          configurable: true,
          enumerable: originalDescriptor?.enumerable ?? true,
          get: () => captured,
          set: (value: MonacoApi | undefined) => {
            captured = value;
            if (value) installMonaco(value);
          },
        });
      } catch {
        return;
      }

      restoreMonacoProperty = () => {
        const latest = captured;
        try {
          delete window.monaco;
          if (originalDescriptor) {
            Object.defineProperty(window, 'monaco', originalDescriptor);
            if ('value' in originalDescriptor && latest) window.monaco = latest;
          } else if (latest) {
            window.monaco = latest;
          }
        } catch {
          // The page replaced the descriptor after our trap; leave it intact.
        }
      };

      const initialMonaco = captured;
      if (initialMonaco) installMonaco(initialMonaco);
    }

    function cleanup(): void {
      if (stopped) return;
      stopped = true;
      if (pollTimer !== undefined) window.clearInterval(pollTimer);
      observer?.disconnect();
      providerDisposable?.dispose();
      restoreCreate?.();
      for (const restore of [...restoreEditors]) restore();
      restoreMonacoProperty?.();
      window.removeEventListener('message', handleBridgeResponse);

      for (const pending of pendingRequests.values()) {
        window.clearTimeout(pending.timeoutId);
        pending.reject(new Error('LeetSense was reloaded'));
      }
      pendingRequests.clear();
      for (const pending of pendingPings.values()) {
        window.clearTimeout(pending.timeoutId);
        pending.reject(new Error('LeetSense was reloaded'));
      }
      pendingPings.clear();

      if (window.__leetsense_cleanup === cleanup) {
        delete window.__leetsense_cleanup;
      }
    }

    window.__leetsense_cleanup = cleanup;
    window.addEventListener('message', handleBridgeResponse);
    installMonacoTrap();
    discoverMonaco();

    const pollingStartedAt = Date.now();
    pollTimer = window.setInterval(() => {
      if (Date.now() - pollingStartedAt >= MONACO_POLL_LIMIT_MS) {
        if (pollTimer !== undefined) window.clearInterval(pollTimer);
        pollTimer = undefined;
        return;
      }
      discoverMonaco();
    }, MONACO_POLL_INTERVAL_MS);

    observer = new MutationObserver(() => discoverMonaco());
    observer.observe(document.documentElement, { childList: true, subtree: true });
  },
});
