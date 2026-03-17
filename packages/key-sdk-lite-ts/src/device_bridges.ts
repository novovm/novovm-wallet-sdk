import { AirGapQrFramesBridge } from "./router";
import {
  decodeSignResultFromFrames,
  parseQrShardFrame,
  type QrShardFrameV1
} from "./qr_frames";
import {
  UsbSessionBridge,
  type UsbSignReplyV1,
  type UsbSignRequestV1
} from "./usb_session";

export interface QrDisplaySink {
  displayFrames(frames: string[]): Promise<void> | void;
}

export interface QrScanSource {
  scanNextFrame(timeoutMs: number): Promise<string | null>;
}

export interface QrPollingBridgeOptions {
  timeoutMs?: number;
  pollIntervalMs?: number;
}

export class PollingQrFramesBridge implements AirGapQrFramesBridge {
  private readonly display: QrDisplaySink;
  private readonly scanner: QrScanSource;
  private readonly timeoutMs: number;
  private readonly pollIntervalMs: number;

  constructor(
    display: QrDisplaySink,
    scanner: QrScanSource,
    options?: QrPollingBridgeOptions
  ) {
    this.display = display;
    this.scanner = scanner;
    this.timeoutMs = options?.timeoutMs ?? 45_000;
    this.pollIntervalMs = options?.pollIntervalMs ?? 120;
  }

  async requestSignatureFrames(intentFrames: string[]): Promise<string[]> {
    await this.display.displayFrames(intentFrames);
    const startedAt = Date.now();
    const parsedIntent0 = parseQrShardFrame(intentFrames[0]);
    const targetSession = parsedIntent0.sessionId;
    const targetIntent = parsedIntent0.intentId;

    const collected = new Map<number, string>();
    let expectedTotal = -1;
    while (Date.now() - startedAt <= this.timeoutMs) {
      const raw = await this.scanner.scanNextFrame(this.pollIntervalMs);
      if (!raw) {
        await sleep(this.pollIntervalMs);
        continue;
      }
      let frame: QrShardFrameV1;
      try {
        frame = parseQrShardFrame(raw);
      } catch {
        continue;
      }
      if (
        frame.channel !== "novovm_key_qr" ||
        frame.v !== "1" ||
        frame.kind !== "result" ||
        frame.sessionId !== targetSession ||
        frame.intentId !== targetIntent
      ) {
        continue;
      }
      if (expectedTotal < 0) {
        expectedTotal = frame.total;
      }
      if (frame.total !== expectedTotal || frame.index < 0 || frame.index >= expectedTotal) {
        continue;
      }
      collected.set(frame.index, raw);
      if (collected.size === expectedTotal) {
        const ordered: string[] = [];
        for (let i = 0; i < expectedTotal; i += 1) {
          const x = collected.get(i);
          if (!x) {
            throw new Error("SIGN_FAILED");
          }
          ordered.push(x);
        }
        // decode once for checksum and structure guard
        decodeSignResultFromFrames(ordered);
        return ordered;
      }
    }
    throw new Error("SIGN_FAILED");
  }
}

export interface UsbByteTransport {
  writePacket(payload: string): Promise<void> | void;
  readPacket(timeoutMs: number): Promise<string | null>;
}

export interface UsbPacketCodec {
  encodeRequest(input: UsbSignRequestV1): string;
  decodeReply(packet: string): UsbSignReplyV1;
}

export interface UsbByteBridgeOptions {
  codec?: UsbPacketCodec;
}

export class UsbByteSessionBridge implements UsbSessionBridge {
  private readonly transport: UsbByteTransport;
  private readonly codec: UsbPacketCodec;

  constructor(transport: UsbByteTransport, options?: UsbByteBridgeOptions) {
    this.transport = transport;
    this.codec = options?.codec ?? jsonPacketCodec;
  }

  async sendRequest(input: UsbSignRequestV1): Promise<void> {
    const encoded = this.codec.encodeRequest(input);
    await this.transport.writePacket(encoded);
  }

  async receiveReply(input: { sessionId: string; timeoutMs: number }): Promise<UsbSignReplyV1> {
    const startedAt = Date.now();
    while (Date.now() - startedAt <= input.timeoutMs) {
      const raw = await this.transport.readPacket(Math.min(250, input.timeoutMs));
      if (!raw) {
        continue;
      }
      let reply: UsbSignReplyV1;
      try {
        reply = this.codec.decodeReply(raw);
      } catch {
        continue;
      }
      if (reply.v !== "1" || reply.sessionId !== input.sessionId) {
        continue;
      }
      return reply;
    }
    throw new Error("SIGN_FAILED");
  }
}

export const jsonPacketCodec: UsbPacketCodec = {
  encodeRequest: (input: UsbSignRequestV1) => JSON.stringify(input),
  decodeReply: (packet: string) => JSON.parse(packet) as UsbSignReplyV1
};

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
