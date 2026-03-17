import { SignIntentV1, SignResultV1 } from "./types";

export type QrShardKind = "intent" | "result";

export interface QrShardFrameV1 {
  v: "1";
  channel: "novovm_key_qr";
  kind: QrShardKind;
  sessionId: string;
  intentId: string;
  index: number;
  total: number;
  payloadB64: string;
  frameHash: string;
}

export interface EncodeQrFramesOptions {
  sessionId?: string;
  maxPayloadChars?: number;
}

export function encodeSignIntentFrames(
  intent: SignIntentV1,
  options?: EncodeQrFramesOptions
): string[] {
  return encodeShardedFrames("intent", intent.intentId, intent, options);
}

export function decodeSignIntentFromFrames(frames: string[]): SignIntentV1 {
  const payload = decodeShardedFrames("intent", frames);
  return JSON.parse(payload) as SignIntentV1;
}

export function encodeSignResultFrames(
  result: SignResultV1,
  options?: EncodeQrFramesOptions
): string[] {
  return encodeShardedFrames("result", result.intentId, result, options);
}

export function decodeSignResultFromFrames(frames: string[]): SignResultV1 {
  const payload = decodeShardedFrames("result", frames);
  return JSON.parse(payload) as SignResultV1;
}

export function parseQrShardFrame(input: string): QrShardFrameV1 {
  return JSON.parse(input) as QrShardFrameV1;
}

function encodeShardedFrames(
  kind: QrShardKind,
  intentId: string,
  payload: SignIntentV1 | SignResultV1,
  options?: EncodeQrFramesOptions
): string[] {
  const sessionId = options?.sessionId ?? generateQrSessionId();
  const maxPayloadChars = Math.max(128, options?.maxPayloadChars ?? 800);
  const payloadB64 = bytesToBase64(new TextEncoder().encode(JSON.stringify(payload)));
  const chunks = chunkString(payloadB64, maxPayloadChars);
  const total = chunks.length;
  const out: string[] = [];
  for (let i = 0; i < total; i += 1) {
    const frame: QrShardFrameV1 = {
      v: "1",
      channel: "novovm_key_qr",
      kind,
      sessionId,
      intentId,
      index: i,
      total,
      payloadB64: chunks[i],
      frameHash: fnv1aHex(chunks[i])
    };
    out.push(JSON.stringify(frame));
  }
  return out;
}

function decodeShardedFrames(expectedKind: QrShardKind, frames: string[]): string {
  if (!frames.length) {
    throw new Error("INVALID_PAYLOAD");
  }
  const parsed = frames.map(parseQrShardFrame);
  const first = parsed[0];
  if (first.channel !== "novovm_key_qr" || first.v !== "1" || first.kind !== expectedKind) {
    throw new Error("INVALID_PAYLOAD");
  }
  const sessionId = first.sessionId;
  const intentId = first.intentId;
  const total = first.total;
  if (total <= 0) {
    throw new Error("INVALID_PAYLOAD");
  }
  if (parsed.length !== total) {
    throw new Error("INVALID_PAYLOAD");
  }

  const ordered = [...parsed].sort((a, b) => a.index - b.index);
  for (let i = 0; i < ordered.length; i += 1) {
    const x = ordered[i];
    if (
      x.channel !== "novovm_key_qr" ||
      x.v !== "1" ||
      x.kind !== expectedKind ||
      x.sessionId !== sessionId ||
      x.intentId !== intentId ||
      x.total !== total ||
      x.index !== i ||
      x.frameHash !== fnv1aHex(x.payloadB64)
    ) {
      throw new Error("INVALID_PAYLOAD");
    }
  }

  const payloadB64 = ordered.map((x) => x.payloadB64).join("");
  return new TextDecoder().decode(base64ToBytes(payloadB64));
}

export function generateQrSessionId(): string {
  const now = Date.now().toString(36);
  const rand = Math.floor(Math.random() * 0x7fffffff).toString(36);
  return `qr_${now}_${rand}`;
}

function chunkString(input: string, chunkLen: number): string[] {
  const out: string[] = [];
  for (let i = 0; i < input.length; i += chunkLen) {
    out.push(input.slice(i, i + chunkLen));
  }
  return out.length ? out : [""];
}

function fnv1aHex(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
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
