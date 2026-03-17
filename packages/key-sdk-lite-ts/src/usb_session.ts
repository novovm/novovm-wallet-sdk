import { SignIntentV1, SignResultV1 } from "./types";
import type { LiteModeSigner } from "./router";

export type UsbSessionState =
  | "init"
  | "request_ready"
  | "request_sent"
  | "reply_received"
  | "verified"
  | "done"
  | "timeout"
  | "failed";

export interface UsbSignRequestV1 {
  v: "1";
  sessionId: string;
  intentId: string;
  challengeEcho: string;
  sentAtMs: number;
  timeoutMs: number;
  intentJson: string;
}

export interface UsbSignReplyV1 {
  v: "1";
  sessionId: string;
  intentId: string;
  challengeEcho?: string;
  repliedAtMs: number;
  resultJson: string;
  deviceId?: string;
}

export interface UsbSessionBridge {
  sendRequest(input: UsbSignRequestV1): Promise<void> | void;
  receiveReply(input: { sessionId: string; timeoutMs: number }): Promise<UsbSignReplyV1>;
}

export interface UsbSessionEvent {
  sessionId: string;
  intentId: string;
  state: UsbSessionState;
  timestampMs: number;
  message?: string;
}

export type UsbSessionObserver = (event: UsbSessionEvent) => void;

export interface UsbSignSessionOptions {
  timeoutMs?: number;
  nowMs?: () => number;
  observe?: UsbSessionObserver;
  sessionId?: string;
  challengeFactory?: (intent: SignIntentV1) => string;
  enforceChallengeEcho?: boolean;
}

export class UsbSignSession {
  private readonly intent: SignIntentV1;
  private readonly bridge: UsbSessionBridge;
  private readonly timeoutMs: number;
  private readonly nowMs: () => number;
  private readonly observe?: UsbSessionObserver;
  private readonly sessionId: string;
  private readonly challengeFactory: (intent: SignIntentV1) => string;
  private readonly enforceChallengeEcho: boolean;

  constructor(
    intent: SignIntentV1,
    bridge: UsbSessionBridge,
    options?: UsbSignSessionOptions
  ) {
    this.intent = intent;
    this.bridge = bridge;
    this.timeoutMs = options?.timeoutMs ?? 30_000;
    this.nowMs = options?.nowMs ?? (() => Date.now());
    this.observe = options?.observe;
    this.sessionId = options?.sessionId ?? generateUsbSessionId();
    this.challengeFactory = options?.challengeFactory ?? defaultChallengeEcho;
    this.enforceChallengeEcho = options?.enforceChallengeEcho ?? true;
  }

  async run(): Promise<SignResultV1> {
    const now = this.nowMs();
    this.emit("init");
    if (this.intent.expiresAtMs <= now) {
      this.emit("failed", "intent expired");
      throw new Error("INTENT_EXPIRED");
    }
    if (!this.intent.payloadHash || !this.intent.challenge || !this.intent.intentId) {
      this.emit("failed", "invalid intent payload");
      throw new Error("INVALID_PAYLOAD");
    }

    const request: UsbSignRequestV1 = {
      v: "1",
      sessionId: this.sessionId,
      intentId: this.intent.intentId,
      challengeEcho: this.challengeFactory(this.intent),
      sentAtMs: now,
      timeoutMs: this.timeoutMs,
      intentJson: JSON.stringify(this.intent)
    };
    this.emit("request_ready");
    await this.bridge.sendRequest(request);
    this.emit("request_sent");

    const reply = await withTimeout(
      this.bridge.receiveReply({
        sessionId: this.sessionId,
        timeoutMs: this.timeoutMs
      }),
      this.timeoutMs
    ).catch((err) => {
      this.emit("timeout", String(err));
      throw new Error("SIGN_FAILED");
    });

    this.emit("reply_received");
    if (reply.v !== "1" || reply.sessionId !== this.sessionId || reply.intentId !== this.intent.intentId) {
      this.emit("failed", "session mismatch");
      throw new Error("POLICY_MISMATCH");
    }
    if (this.enforceChallengeEcho) {
      if (!reply.challengeEcho || reply.challengeEcho !== request.challengeEcho) {
        this.emit("failed", "challenge mismatch");
        throw new Error("POLICY_MISMATCH");
      }
    }
    const result = JSON.parse(reply.resultJson) as SignResultV1;
    if (!result.signature || result.intentId !== this.intent.intentId) {
      this.emit("failed", "invalid sign result");
      throw new Error("SIGN_FAILED");
    }
    this.emit("verified");
    this.emit("done");
    return {
      ...result,
      version: "1",
      intentId: this.intent.intentId,
      deviceId: result.deviceId ?? reply.deviceId,
      signedAtMs: result.signedAtMs ?? this.nowMs()
    };
  }

  private emit(state: UsbSessionState, message?: string): void {
    if (!this.observe) {
      return;
    }
    this.observe({
      sessionId: this.sessionId,
      intentId: this.intent.intentId,
      state,
      timestampMs: this.nowMs(),
      message
    });
  }
}

export function createUsbSessionSigner(
  bridge: UsbSessionBridge,
  options?: Omit<UsbSignSessionOptions, "sessionId">
): LiteModeSigner {
  return {
    signIntent: (intent: SignIntentV1) => {
      const session = new UsbSignSession(intent, bridge, options);
      return session.run();
    }
  };
}

export function generateUsbSessionId(): string {
  const now = Date.now().toString(36);
  const rand = Math.floor(Math.random() * 0x7fffffff).toString(36);
  return `usb_${now}_${rand}`;
}

function defaultChallengeEcho(intent: SignIntentV1): string {
  const seed = `${intent.intentId}|${intent.challenge}|${intent.payloadHash}`;
  let hash = 0x811c9dc5;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    let done = false;
    const timer = setTimeout(() => {
      if (!done) {
        done = true;
        reject(new Error("timeout"));
      }
    }, timeoutMs);

    promise.then(
      (v) => {
        if (done) {
          return;
        }
        done = true;
        clearTimeout(timer);
        resolve(v);
      },
      (err) => {
        if (done) {
          return;
        }
        done = true;
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}
