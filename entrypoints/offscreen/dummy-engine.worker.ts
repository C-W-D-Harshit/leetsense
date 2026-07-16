/// <reference lib="webworker" />

import {
  isEngineRequest,
  type EngineResponse,
} from '../../utils/protocol';

self.addEventListener('message', (event: MessageEvent<unknown>) => {
  if (!isEngineRequest(event.data)) return;

  const response: EngineResponse = {
    id: event.data.id,
    result: {
      items: [
        {
          label: 'leetSenseWorks',
          kind: 'text',
          detail: 'LeetSense pipeline OK',
        },
      ],
    },
  };

  self.postMessage(response);
});
