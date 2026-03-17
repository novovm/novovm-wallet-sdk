import { UsbByteTransport } from "./device_bridges";

export interface SerialPortLike {
  readable?: ReadableStream<Uint8Array>;
  writable?: WritableStream<Uint8Array>;
  open(options: { baudRate: number; bufferSize?: number }): Promise<void>;
  close(): Promise<void>;
}

export interface HidInputReportEventLike {
  reportId: number;
  data: DataView;
}

export interface HIDDeviceLike {
  opened: boolean;
  open(): Promise<void>;
  close(): Promise<void>;
  sendReport(reportId: number, data: BufferSource): Promise<void>;
  addEventListener(
    type: "inputreport",
    listener: (event: HidInputReportEventLike) => void
  ): void;
  removeEventListener(
    type: "inputreport",
    listener: (event: HidInputReportEventLike) => void
  ): void;
}

export interface WebSerialLineTransportOptions {
  baudRate?: number;
  lineSeparator?: string;
  readChunkSize?: number;
}

export class WebSerialLineTransport implements UsbByteTransport {
  private readonly port: SerialPortLike;
  private readonly baudRate: number;
  private readonly lineSeparator: string;
  private readonly readChunkSize: number;
  private reader?: ReadableStreamDefaultReader<Uint8Array>;
  private writer?: WritableStreamDefaultWriter<Uint8Array>;
  private pumpTask?: Promise<void>;
  private readStopped = false;
  private queue: string[] = [];
  private waiters: Array<(line: string | null) => void> = [];
  private buffer = "";

  constructor(port: SerialPortLike, options?: WebSerialLineTransportOptions) {
    this.port = port;
    this.baudRate = options?.baudRate ?? 115200;
    this.lineSeparator = options?.lineSeparator ?? "\n";
    this.readChunkSize = options?.readChunkSize ?? 1024;
  }

  async open(): Promise<void> {
    if (!this.port.readable || !this.port.writable) {
      await this.port.open({
        baudRate: this.baudRate,
        bufferSize: this.readChunkSize
      });
    }
    if (!this.port.readable || !this.port.writable) {
      throw new Error("SIGN_FAILED");
    }
    this.reader = this.port.readable.getReader();
    this.writer = this.port.writable.getWriter();
    this.readStopped = false;
    this.pumpTask = this.pumpReadLoop();
  }

  async close(): Promise<void> {
    this.readStopped = true;
    try {
      await this.reader?.cancel();
    } catch {
      // ignore
    }
    this.reader?.releaseLock();
    this.reader = undefined;
    this.writer?.releaseLock();
    this.writer = undefined;
    try {
      await this.port.close();
    } catch {
      // ignore
    }
  }

  async writePacket(payload: string): Promise<void> {
    if (!this.writer) {
      throw new Error("SIGN_FAILED");
    }
    const encoder = new TextEncoder();
    await this.writer.write(encoder.encode(payload + this.lineSeparator));
  }

  async readPacket(timeoutMs: number): Promise<string | null> {
    if (this.queue.length > 0) {
      return this.queue.shift() ?? null;
    }
    return new Promise<string | null>((resolve) => {
      const timer = setTimeout(() => {
        const idx = this.waiters.indexOf(waiter);
        if (idx >= 0) {
          this.waiters.splice(idx, 1);
        }
        resolve(null);
      }, timeoutMs);
      const waiter = (line: string | null) => {
        clearTimeout(timer);
        resolve(line);
      };
      this.waiters.push(waiter);
    });
  }

  private async pumpReadLoop(): Promise<void> {
    if (!this.reader) {
      return;
    }
    const decoder = new TextDecoder();
    while (!this.readStopped && this.reader) {
      let readOut: ReadableStreamReadResult<Uint8Array>;
      try {
        readOut = await this.reader.read();
      } catch {
        break;
      }
      if (readOut.done) {
        break;
      }
      if (!readOut.value) {
        continue;
      }
      this.buffer += decoder.decode(readOut.value, { stream: true });
      this.drainBuffer();
    }
  }

  private drainBuffer(): void {
    for (;;) {
      const idx = this.buffer.indexOf(this.lineSeparator);
      if (idx < 0) {
        break;
      }
      const line = this.buffer.slice(0, idx).trim();
      this.buffer = this.buffer.slice(idx + this.lineSeparator.length);
      if (!line) {
        continue;
      }
      if (this.waiters.length > 0) {
        const waiter = this.waiters.shift();
        waiter?.(line);
      } else {
        this.queue.push(line);
      }
    }
  }
}

export interface WebHidPacketTransportOptions {
  outReportId?: number;
  inReportId?: number;
}

export class WebHidPacketTransport implements UsbByteTransport {
  private readonly device: HIDDeviceLike;
  private readonly outReportId: number;
  private readonly inReportId: number;
  private queue: string[] = [];
  private waiters: Array<(line: string | null) => void> = [];
  private readonly onInputReport = (event: HidInputReportEventLike) => {
    if (this.inReportId >= 0 && event.reportId !== this.inReportId) {
      return;
    }
    const bytes = new Uint8Array(event.data.buffer.slice(0));
    const text = new TextDecoder().decode(bytes).trim();
    if (!text) {
      return;
    }
    if (this.waiters.length > 0) {
      const waiter = this.waiters.shift();
      waiter?.(text);
    } else {
      this.queue.push(text);
    }
  };

  constructor(device: HIDDeviceLike, options?: WebHidPacketTransportOptions) {
    this.device = device;
    this.outReportId = options?.outReportId ?? 1;
    this.inReportId = options?.inReportId ?? -1;
  }

  async open(): Promise<void> {
    if (!this.device.opened) {
      await this.device.open();
    }
    this.device.addEventListener("inputreport", this.onInputReport);
  }

  async close(): Promise<void> {
    this.device.removeEventListener("inputreport", this.onInputReport);
    if (this.device.opened) {
      await this.device.close();
    }
  }

  async writePacket(payload: string): Promise<void> {
    if (!this.device.opened) {
      throw new Error("SIGN_FAILED");
    }
    const bytes = new TextEncoder().encode(payload);
    await this.device.sendReport(this.outReportId, bytes);
  }

  async readPacket(timeoutMs: number): Promise<string | null> {
    if (this.queue.length > 0) {
      return this.queue.shift() ?? null;
    }
    return new Promise<string | null>((resolve) => {
      const timer = setTimeout(() => {
        const idx = this.waiters.indexOf(waiter);
        if (idx >= 0) {
          this.waiters.splice(idx, 1);
        }
        resolve(null);
      }, timeoutMs);
      const waiter = (line: string | null) => {
        clearTimeout(timer);
        resolve(line);
      };
      this.waiters.push(waiter);
    });
  }
}

export interface FrameQueueScanSource {
  push(frame: string): void;
  pop(timeoutMs: number): Promise<string | null>;
}

export class InMemoryFrameQueue implements FrameQueueScanSource {
  private queue: string[] = [];
  private waiters: Array<(frame: string | null) => void> = [];

  push(frame: string): void {
    if (this.waiters.length > 0) {
      const waiter = this.waiters.shift();
      waiter?.(frame);
      return;
    }
    this.queue.push(frame);
  }

  async pop(timeoutMs: number): Promise<string | null> {
    if (this.queue.length > 0) {
      return this.queue.shift() ?? null;
    }
    return new Promise<string | null>((resolve) => {
      const timer = setTimeout(() => {
        const idx = this.waiters.indexOf(waiter);
        if (idx >= 0) {
          this.waiters.splice(idx, 1);
        }
        resolve(null);
      }, timeoutMs);
      const waiter = (frame: string | null) => {
        clearTimeout(timer);
        resolve(frame);
      };
      this.waiters.push(waiter);
    });
  }
}
