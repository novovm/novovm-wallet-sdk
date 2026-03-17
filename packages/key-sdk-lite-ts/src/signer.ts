import { SignIntentV1, SignResultV1 } from "./types";

export interface KeyLiteSigner {
  verifyIntent(intent: SignIntentV1, nowMs?: number): { ok: true } | { ok: false; code: string };
  renderReview(intent: SignIntentV1): string[];
  signIntent(intent: SignIntentV1): Promise<SignResultV1>;
}

export class InMemoryLiteSigner implements KeyLiteSigner {
  constructor(
    private readonly signFn: (intent: SignIntentV1) => Promise<SignResultV1>
  ) {}

  verifyIntent(intent: SignIntentV1, nowMs: number = Date.now()) {
    if (!intent.payloadHash || !intent.challenge) {
      return { ok: false as const, code: "INVALID_PAYLOAD" };
    }
    if (intent.expiresAtMs <= nowMs) {
      return { ok: false as const, code: "INTENT_EXPIRED" };
    }
    return { ok: true as const };
  }

  renderReview(intent: SignIntentV1): string[] {
    return [
      `domain: ${intent.domain}`,
      `chain: ${intent.chain}`,
      `to: ${intent.to}`,
      `amount: ${intent.amount}`,
      `asset: ${intent.asset.standard}:${intent.asset.assetId}`,
      `nonce: ${intent.nonce}`
    ];
  }

  signIntent(intent: SignIntentV1): Promise<SignResultV1> {
    return this.signFn(intent);
  }
}
