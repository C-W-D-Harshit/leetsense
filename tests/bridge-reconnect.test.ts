import { describe, expect, it } from 'vitest';

import { BridgeReconnectPolicy } from '../lib/bridge/reconnect-policy';

describe('bridge reconnect policy', () => {
  it('limits automatic retries without wedging later user demand', () => {
    const policy = new BridgeReconnectPolicy(1);

    expect(policy.takeAutomaticAttempt()).toBe(1);
    expect(policy.takeAutomaticAttempt()).toBeUndefined();
    expect(policy.allowDemandConnection()).toBe(true);

    policy.recordResponse();
    expect(policy.takeAutomaticAttempt()).toBe(1);
  });
});
