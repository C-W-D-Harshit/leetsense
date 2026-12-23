import { describe, expect, it, vi } from 'vitest';

import {
  routeEngineRequest,
  type RoutedLanguageBackend,
} from '../lib/offscreen/engine-router';

function backend(): RoutedLanguageBackend {
  return {
    handleSync: vi.fn(),
    handleFeature: vi.fn(),
    control: vi.fn(async () => {}),
    release: vi.fn(),
  };
}

describe('offscreen engine router', () => {
  it('routes a lifecycle command to one language and acknowledges its correlation', async () => {
    const python = backend();
    const cpp = backend();
    const java = backend();
    const messages: unknown[] = [];
    const port = {
      postMessage: (message: unknown) => messages.push(message),
    } as unknown as Browser.runtime.Port;

    routeEngineRequest(
      {
        id: 'control-1',
        language: 'cpp',
        method: 'control',
        action: 'stop',
      },
      port,
      { python3: python, cpp, java },
    );

    await vi.waitFor(() =>
      expect(messages).toEqual([
        {
          id: 'control-1',
          type: 'CONTROL_ACK',
          language: 'cpp',
          action: 'stop',
        },
      ]),
    );
    expect(cpp.control).toHaveBeenCalledWith('stop');
    expect(python.control).not.toHaveBeenCalled();
    expect(python.release).not.toHaveBeenCalled();
  });

  it('returns a bounded command error without changing the other backend', async () => {
    const python = backend();
    const cpp = backend();
    const java = backend();
    vi.mocked(python.control).mockRejectedValue(
      new Error('Start the language server instead'),
    );
    const messages: unknown[] = [];
    const port = {
      postMessage: (message: unknown) => messages.push(message),
    } as unknown as Browser.runtime.Port;

    routeEngineRequest(
      {
        id: 'control-2',
        language: 'python3',
        method: 'control',
        action: 'restart',
      },
      port,
      { python3: python, cpp, java },
    );

    await vi.waitFor(() =>
      expect(messages[0]).toMatchObject({
        id: 'control-2',
        type: 'CONTROL_ACK',
        language: 'python3',
        action: 'restart',
        error: 'Start the language server instead',
      }),
    );
    expect(cpp.control).not.toHaveBeenCalled();
  });

  it('moves a tab to the synchronized language and releases every other engine', () => {
    const python = backend();
    const cpp = backend();
    const java = backend();
    const port = {} as Browser.runtime.Port;

    routeEngineRequest(
      {
        language: 'java',
        method: 'docSync',
        params: { text: 'class Solution {}', version: 1 },
      },
      port,
      { python3: python, cpp, java },
    );

    expect(java.handleSync).toHaveBeenCalledWith(port, {
      text: 'class Solution {}',
      version: 1,
    });
    expect(java.release).not.toHaveBeenCalled();
    expect(python.release).toHaveBeenCalledWith(port);
    expect(cpp.release).toHaveBeenCalledWith(port);
  });
});
