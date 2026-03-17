import {
  LiteVerifyError,
  SignIntentV1,
  SignResultV1
} from "./types";
import {
  decodeSignResultFromFrames,
  encodeSignIntentFrames,
  type EncodeQrFramesOptions
} from "./qr_frames";
import {
  createUsbSessionSigner,
  type UsbSessionBridge,
  type UsbSessionObserver
} from "./usb_session";

export type SignerMode = "airgap_qr" | "usb_c" | "local";

export interface LiteModeSigner {
  signIntent(intent: SignIntentV1): Promise<SignResultV1>;
}

export interface SignerRouterOptions {
  airGapQrSigner?: LiteModeSigner;
  usbSigner?: LiteModeSigner;
  localSigner?: LiteModeSigner;
  nowMs?: () => number;
  replayCacheRetainMs?: number;
}

export interface VerifyIntentResultOk {
  ok: true;
}

export interface VerifyIntentResultErr {
  ok: false;
  code: LiteVerifyError;
  message?: string;
}

export type VerifyIntentResult = VerifyIntentResultOk | VerifyIntentResultErr;

export class SignerRouter {
  private readonly nowMs: () => number;
  private readonly replayCacheRetainMs: number;
  private readonly seenIntentIds = new Map<string, number>();
  private readonly seenChallenges = new Map<string, number>();
  private readonly airGapQrSigner?: LiteModeSigner;
  private readonly usbSigner?: LiteModeSigner;
  private readonly localSigner?: LiteModeSigner;

  constructor(options: SignerRouterOptions) {
    this.nowMs = options.nowMs ?? (() => Date.now());
    this.replayCacheRetainMs = options.replayCacheRetainMs ?? 10 * 60 * 1000;
    this.airGapQrSigner = options.airGapQrSigner;
    this.usbSigner = options.usbSigner;
    this.localSigner = options.localSigner;
  }

  verifyIntent(intent: SignIntentV1, nowMs: number = this.nowMs()): VerifyIntentResult {
    this.cleanupReplayCache(nowMs);
    return verifySignIntentV1(intent, {
      nowMs,
      seenIntentIds: this.seenIntentIds,
      seenChallenges: this.seenChallenges
    });
  }

  renderReview(intent: SignIntentV1): string[] {
    if (intent.humanReview?.lines?.length) {
      return intent.humanReview.lines;
    }
    return defaultReviewLines(intent);
  }

  async sign(intent: SignIntentV1, mode: SignerMode): Promise<SignResultV1> {
    const nowMs = this.nowMs();
    const verify = this.verifyIntent(intent, nowMs);
    if (!verify.ok) {
      throw new Error(verify.code);
    }

    const signer = this.resolveSigner(mode);
    this.markReplaySeen(intent, nowMs);
    const signed = await signer.signIntent(intent);
    return normalizeSignResult(intent, signed, nowMs);
  }

  private resolveSigner(mode: SignerMode): LiteModeSigner {
    if (mode === "airgap_qr" && this.airGapQrSigner) {
      return this.airGapQrSigner;
    }
    if (mode === "usb_c" && this.usbSigner) {
      return this.usbSigner;
    }
    if (mode === "local" && this.localSigner) {
      return this.localSigner;
    }
    throw new Error(`signer mode not configured: ${mode}`);
  }

  private markReplaySeen(intent: SignIntentV1, nowMs: number): void {
    const expireAt = Math.max(intent.expiresAtMs, nowMs + this.replayCacheRetainMs);
    this.seenIntentIds.set(intent.intentId, expireAt);
    this.seenChallenges.set(intent.challenge, expireAt);
  }

  private cleanupReplayCache(nowMs: number): void {
    for (const [k, expireAt] of this.seenIntentIds.entries()) {
      if (expireAt <= nowMs) {
        this.seenIntentIds.delete(k);
      }
    }
    for (const [k, expireAt] of this.seenChallenges.entries()) {
      if (expireAt <= nowMs) {
        this.seenChallenges.delete(k);
      }
    }
  }
}

export function verifySignIntentV1(
  intent: SignIntentV1,
  input?: {
    nowMs?: number;
    seenIntentIds?: ReadonlyMap<string, number> | ReadonlySet<string>;
    seenChallenges?: ReadonlyMap<string, number> | ReadonlySet<string>;
  }
): VerifyIntentResult {
  const nowMs = input?.nowMs ?? Date.now();
  if (intent.version !== "1") {
    return { ok: false, code: "INVALID_PAYLOAD", message: "unsupported version" };
  }
  if (!intent.intentId || !intent.payloadHash || !intent.challenge) {
    return { ok: false, code: "INVALID_PAYLOAD", message: "missing core fields" };
  }
  if (!intent.to || !intent.amount || !intent.asset?.assetId || !intent.asset?.standard) {
    return { ok: false, code: "INVALID_PAYLOAD", message: "missing transfer fields" };
  }
  if (intent.expiresAtMs <= nowMs) {
    return { ok: false, code: "INTENT_EXPIRED" };
  }
  if (hasReplay(input?.seenIntentIds, intent.intentId) || hasReplay(input?.seenChallenges, intent.challenge)) {
    return { ok: false, code: "INTENT_REPLAY" };
  }
  return { ok: true };
}

export function defaultReviewLines(intent: SignIntentV1): string[] {
  return [
    `domain: ${intent.domain}`,
    `chain: ${intent.chain}`,
    `to: ${intent.to}`,
    `amount: ${intent.amount}`,
    `asset: ${intent.asset.standard}:${intent.asset.assetId}`,
    `nonce: ${intent.nonce}`
  ];
}

export interface AirGapQrBridge {
  requestSignatureFrame(intentFrameB64: string): Promise<string>;
}

export interface AirGapQrFramesBridge {
  requestSignatureFrames(intentFrames: string[]): Promise<string[]>;
}

export interface UsbSignerBridge {
  requestSignatureJson(intentJson: string): Promise<string>;
}

export function createAirGapQrSigner(bridge: AirGapQrBridge): LiteModeSigner {
  return {
    async signIntent(intent: SignIntentV1): Promise<SignResultV1> {
      const requestFrame = encodeSignIntentFrame(intent);
      const replyFrame = await bridge.requestSignatureFrame(requestFrame);
      return decodeSignResultFrame(replyFrame);
    }
  };
}

export function createUsbSigner(bridge: UsbSignerBridge): LiteModeSigner {
  return {
    async signIntent(intent: SignIntentV1): Promise<SignResultV1> {
      const replyJson = await bridge.requestSignatureJson(JSON.stringify(intent));
      return JSON.parse(replyJson) as SignResultV1;
    }
  };
}

export function createAirGapQrShardedSigner(
  bridge: AirGapQrFramesBridge,
  options?: EncodeQrFramesOptions
): LiteModeSigner {
  return {
    async signIntent(intent: SignIntentV1): Promise<SignResultV1> {
      const requestFrames = encodeSignIntentFrames(intent, options);
      const replyFrames = await bridge.requestSignatureFrames(requestFrames);
      return decodeSignResultFromFrames(replyFrames);
    }
  };
}

export function createUsbSignerBySession(
  bridge: UsbSessionBridge,
  options?: {
    timeoutMs?: number;
    nowMs?: () => number;
    observe?: UsbSessionObserver;
  }
): LiteModeSigner {
  return createUsbSessionSigner(bridge, options);
}

export function createLocalSigner(
  signFn: (intent: SignIntentV1) => Promise<Partial<SignResultV1> | SignResultV1>,
  defaultAlgorithm: string = "secp256k1"
): LiteModeSigner {
  return {
    async signIntent(intent: SignIntentV1): Promise<SignResultV1> {
      const out = await signFn(intent);
      return normalizeSignResult(
        intent,
        {
          ...out,
          algorithm: out.algorithm ?? defaultAlgorithm
        } as SignResultV1,
        Date.now()
      );
    }
  };
}

export function encodeSignIntentFrame(intent: SignIntentV1): string {
  return bytesToBase64(new TextEncoder().encode(JSON.stringify(intent)));
}

export function decodeSignIntentFrame(frameB64: string): SignIntentV1 {
  return JSON.parse(new TextDecoder().decode(base64ToBytes(frameB64))) as SignIntentV1;
}

export function encodeSignResultFrame(result: SignResultV1): string {
  return bytesToBase64(new TextEncoder().encode(JSON.stringify(result)));
}

export function decodeSignResultFrame(frameB64: string): SignResultV1 {
  return JSON.parse(new TextDecoder().decode(base64ToBytes(frameB64))) as SignResultV1;
}

function hasReplay(
  input: ReadonlyMap<string, number> | ReadonlySet<string> | undefined,
  key: string
): boolean {
  if (!input) {
    return false;
  }
  if (input instanceof Set) {
    return input.has(key);
  }
  return input.has(key);
}

function normalizeSignResult(
  intent: SignIntentV1,
  result: SignResultV1,
  nowMs: number
): SignResultV1 {
  if (!result || !result.signature) {
    throw new Error("SIGN_FAILED");
  }
  if (result.intentId !== intent.intentId) {
    throw new Error("POLICY_MISMATCH");
  }
  return {
    version: "1",
    intentId: intent.intentId,
    algorithm: result.algorithm || "secp256k1",
    signature: result.signature,
    pubkeyHint: result.pubkeyHint,
    deviceId: result.deviceId,
    attestation: result.attestation,
    signedAtMs: result.signedAtMs ?? nowMs
  };
}

function bytesToBase64(bytes: Uint8Array): string {
  const bufferCtor = (globalThis as unknown as {
    Buffer?: { from: (input: Uint8Array) => { toString: (encoding: string) => string } };
  }).Buffer;
  if (bufferCtor) {
    return bufferCtor.from(bytes).toString("base64");
  }
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(base64: string): Uint8Array {
  const bufferCtor = (globalThis as unknown as {
    Buffer?: {
      from: (input: string, encoding: string) => { [index: number]: number; length: number };
    };
  }).Buffer;
  if (bufferCtor) {
    return new Uint8Array(bufferCtor.from(base64, "base64"));
  }
  const binary = atob(base64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}
