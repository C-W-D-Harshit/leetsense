import type {
  EnsureOffscreenMessage,
  EnsureOffscreenResponse,
  OffscreenIdleProbeResponse,
  ReviewPromptRuntimeResponse,
} from '../utils/protocol';
import {
  isOffscreenIdleControlMessage,
  isReviewPromptRuntimeMessage,
} from '../utils/protocol';
import { OffscreenDocumentController } from '../lib/offscreen/document-controller';
import { performanceLog } from '../lib/observability/performance-log';
import { ReviewPromptStore } from '../lib/review/review-prompt-store';
import { chromeWebStoreReviewUrl } from '../lib/review/chrome-web-store';

const OFFSCREEN_PATH = '/offscreen.html';

export default defineBackground(() => {
  const reviewPromptStore = new ReviewPromptStore();

  async function hasOffscreenDocument(): Promise<boolean> {
    const documentUrl = browser.runtime.getURL(OFFSCREEN_PATH);
    const contexts = await browser.runtime.getContexts({
      contextTypes: ['OFFSCREEN_DOCUMENT'],
      documentUrls: [documentUrl],
    });

    return contexts.length > 0;
  }

  const controller = new OffscreenDocumentController({
    hasDocument: hasOffscreenDocument,
    createDocument: () =>
      browser.offscreen.createDocument({
        url: OFFSCREEN_PATH,
        reasons: ['WORKERS'],
        justification: 'Hosts language analysis workers',
      }),
    closeDocument: () => browser.offscreen.closeDocument(),
    probeIdle: () =>
      browser.runtime.sendMessage({
        type: 'OFFSCREEN_IDLE',
        action: 'probe',
      }) as Promise<OffscreenIdleProbeResponse | undefined>,
  });

  browser.runtime.onMessage.addListener(
    (
      message: EnsureOffscreenMessage | unknown,
      sender,
      sendResponse: (
        response: EnsureOffscreenResponse | ReviewPromptRuntimeResponse,
      ) => void,
    ) => {
      if (isReviewPromptRuntimeMessage(message)) {
        if (sender.id !== browser.runtime.id) return false;
        const operation =
          message.action === 'qualified-session'
            ? reviewPromptStore
                .recordQualifiedSession()
                .then((eligible) => ({ ok: true, eligible }) as const)
            : reviewPromptStore.claim().then(
                (claimed) =>
                  ({
                    ok: true,
                    claimed,
                    ...(claimed
                      ? { reviewUrl: chromeWebStoreReviewUrl(browser.runtime.id) }
                      : {}),
                  }) as const,
              );
        void operation.then(sendResponse, (error: unknown) => {
          sendResponse({
            ok: false,
            error: error instanceof Error ? error.message : String(error),
          });
        });
        return true;
      }

      if (
        isOffscreenIdleControlMessage(message) &&
        message.action === 'candidate'
      ) {
        if (sender.url !== browser.runtime.getURL(OFFSCREEN_PATH)) return false;
        const startedAt = performance.now();
        void controller.closeIfStillIdle().then(
          (closed) => {
            performanceLog('info', 'offscreen.close.checked', {
              idle: closed,
              closed,
              durationMs: Math.round(performance.now() - startedAt),
            });
          },
          (error: unknown) => {
            performanceLog('error', 'offscreen.close.failed', {
              durationMs: Math.round(performance.now() - startedAt),
              errorName: error instanceof Error ? error.name : 'Error',
            });
            console.error('[LeetSense] offscreen close failed', error);
          },
        );
        return false;
      }
      if (
        typeof message !== 'object' ||
        message === null ||
        !('type' in message) ||
        message.type !== 'ENSURE_OFFSCREEN'
      ) {
        return false;
      }

      const startedAt = performance.now();
      void controller.ensure().then(
        (created) => {
          performanceLog('info', 'offscreen.ensure.complete', {
            durationMs: Math.round(performance.now() - startedAt),
            outcome: 'ok',
            created,
          });
          sendResponse({ ok: true });
        },
        async (error: unknown) => {
          // A second extension context can win the create race. Verify the
          // document before surfacing a failure.
          try {
            if (await hasOffscreenDocument()) {
              performanceLog('info', 'offscreen.ensure.complete', {
                durationMs: Math.round(performance.now() - startedAt),
                outcome: 'race-won-elsewhere',
              });
              sendResponse({ ok: true });
              return;
            }
          } catch {
            // Preserve the original createDocument error below.
          }

          performanceLog('error', 'offscreen.ensure.failed', {
            durationMs: Math.round(performance.now() - startedAt),
            outcome: 'error',
            errorName: error instanceof Error ? error.name : 'Error',
          });
          sendResponse({
            ok: false,
            error: error instanceof Error ? error.message : String(error),
          });
        },
      );

      return true;
    },
  );
});
