export class BridgeReconnectPolicy {
  private automaticAttempts = 0;

  constructor(private readonly maximumAutomaticAttempts: number) {}

  takeAutomaticAttempt(): number | undefined {
    if (this.automaticAttempts >= this.maximumAutomaticAttempts) return undefined;
    this.automaticAttempts += 1;
    return this.automaticAttempts;
  }

  allowDemandConnection(): true {
    return true;
  }

  recordResponse(): void {
    this.automaticAttempts = 0;
  }

  get attemptCount(): number {
    return this.automaticAttempts;
  }
}
