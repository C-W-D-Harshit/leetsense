import type {
  EnsureOffscreenMessage,
  EnsureOffscreenResponse,
} from '../utils/protocol';

const OFFSCREEN_PATH = '/offscreen.html';

export default defineBackground(() => {
  let creatingOffscreen: Promise<void> | undefined;

  async function hasOffscreenDocument(): Promise<boolean> {
    const documentUrl = browser.runtime.getURL(OFFSCREEN_PATH);
    const contexts = await browser.runtime.getContexts({
      contextTypes: ['OFFSCREEN_DOCUMENT'],
      documentUrls: [documentUrl],
    });

    return contexts.length > 0;
  }

  async function ensureOffscreenDocument(): Promise<void> {
    if (await hasOffscreenDocument()) return;
    if (creatingOffscreen) return creatingOffscreen;

    creatingOffscreen = browser.offscreen
      .createDocument({
        url: OFFSCREEN_PATH,
        reasons: ['WORKERS'],
        justification: 'Hosts language analysis workers',
      })
      .finally(() => {
        creatingOffscreen = undefined;
      });

    await creatingOffscreen;
  }

  browser.runtime.onMessage.addListener(
    (
      message: EnsureOffscreenMessage,
      _sender,
      sendResponse: (response: EnsureOffscreenResponse) => void,
    ) => {
      if (message?.type !== 'ENSURE_OFFSCREEN') return false;

      void ensureOffscreenDocument().then(
        () => sendResponse({ ok: true }),
        async (error: unknown) => {
          // A second extension context can win the create race. Verify the
          // document before surfacing a failure.
          try {
            if (await hasOffscreenDocument()) {
              sendResponse({ ok: true });
              return;
            }
          } catch {
            // Preserve the original createDocument error below.
          }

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
