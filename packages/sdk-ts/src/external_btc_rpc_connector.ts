import { ExternalConnectorError } from "./external_connector_error";

export interface ExternalBtcRpcConnectorOptions {
  endpoint: string;
  headers?: Record<string, string>;
}

export interface BtcFeeSuggestion {
  targetBlocks: number;
  feeRateBtcPerKvB: number;
  feeRateSatPerVb: number;
}

export interface BtcUnsignedTransferInput {
  toAddress: string;
  amountSats: string;
  changeAddress?: string;
  feeRateSatPerVb?: number;
  locktime?: number;
  lockUnspents?: boolean;
  replaceable?: boolean;
}

export interface BtcUnsignedTransfer {
  psbt: string;
  feeSats?: string;
  changePosition?: number;
  warnings?: string[];
}

export interface BtcBroadcastResult {
  txid: string;
  status: "submitted";
}

export interface BtcTxStatusResult {
  status: "submitted" | "pending" | "confirmed" | "failed";
  tx?: unknown;
  mempool?: unknown;
}

interface JsonRpcEnvelope<T> {
  jsonrpc: string;
  id: number;
  result?: T;
  error?: { code: number; message: string };
}

interface BtcChainInfo {
  chain?: string;
}

interface BtcScanTxOutSetResult {
  total_amount?: number;
}

interface BtcEstimateSmartFeeResult {
  feerate?: number;
}

interface BtcFundedPsbtResult {
  psbt?: string;
  fee?: number;
  changepos?: number;
  warnings?: string[];
}

export class ExternalBtcRpcConnector {
  private endpoint: string;
  private headers: Record<string, string>;
  private requestSeq = 1;

  constructor(options: ExternalBtcRpcConnectorOptions) {
    this.endpoint = options.endpoint;
    this.headers = options.headers ?? {};
  }

  private async call<T = unknown>(method: string, params: unknown[]): Promise<T> {
    const id = this.requestSeq++;
    let resp: Response;
    try {
      resp = await fetch(this.endpoint, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...this.headers
        },
        body: JSON.stringify({
          jsonrpc: "1.0",
          id,
          method,
          params
        })
      });
    } catch (err) {
      throw new ExternalConnectorError({
        connector: "btc",
        code: "TRANSPORT_ERROR",
        method,
        message: `transport error while calling ${method}`,
        details: err
      });
    }

    if (!resp.ok) {
      let bodyText = "";
      try {
        bodyText = await resp.text();
      } catch (_err) {
        bodyText = "";
      }
      throw new ExternalConnectorError({
        connector: "btc",
        code: "HTTP_ERROR",
        method,
        message: `http status ${resp.status} while calling ${method}`,
        details: {
          status: resp.status,
          statusText: resp.statusText,
          body: bodyText
        }
      });
    }

    let body: JsonRpcEnvelope<T>;
    try {
      body = (await resp.json()) as JsonRpcEnvelope<T>;
    } catch (err) {
      throw new ExternalConnectorError({
        connector: "btc",
        code: "INVALID_RESPONSE",
        method,
        message: `invalid json response for ${method}`,
        details: err
      });
    }

    if (body.error) {
      throw new ExternalConnectorError({
        connector: "btc",
        code: "RPC_ERROR",
        method,
        message: `rpc error ${body.error.code}: ${body.error.message}`,
        details: body.error
      });
    }

    if (!Object.prototype.hasOwnProperty.call(body, "result")) {
      throw new ExternalConnectorError({
        connector: "btc",
        code: "INVALID_RESPONSE",
        method,
        message: `missing result field for ${method}`,
        details: body
      });
    }
    return body.result as T;
  }

  async getChain(): Promise<string> {
    const info = await this.call<BtcChainInfo>("getblockchaininfo", []);
    return info.chain ?? "unknown";
  }

  async getBlockCount(): Promise<number> {
    return this.call<number>("getblockcount", []);
  }

  async getAddressBalanceSats(address: string): Promise<string> {
    if (address.includes("(") || address.includes(")")) {
      throw new ExternalConnectorError({
        connector: "btc",
        code: "INVALID_RESPONSE",
        method: "scantxoutset",
        message: "invalid btc address descriptor format"
      });
    }
    const result = await this.call<BtcScanTxOutSetResult>("scantxoutset", [
      "start",
      [{ desc: `addr(${address})` }]
    ]);
    return btcNumberToSats(result.total_amount ?? 0);
  }

  async getFeeSuggestion(targetBlocks: number = 2): Promise<BtcFeeSuggestion> {
    const out = await this.call<BtcEstimateSmartFeeResult>("estimatesmartfee", [targetBlocks]);
    const feeRateBtcPerKvB = out.feerate ?? 0.00001;
    const feeRateSatPerVb = Math.max(1, Math.ceil((feeRateBtcPerKvB * 100_000_000) / 1000));
    return {
      targetBlocks,
      feeRateBtcPerKvB,
      feeRateSatPerVb
    };
  }

  async buildUnsignedTransfer(input: BtcUnsignedTransferInput): Promise<BtcUnsignedTransfer> {
    const amountSats = normalizeSats(input.amountSats);
    const outputs: Record<string, number> = {
      [input.toAddress]: satsToBtcNumber(amountSats)
    };

    const options: Record<string, unknown> = {
      includeWatching: true,
      replaceable: input.replaceable ?? true
    };
    if (input.changeAddress) {
      options.changeAddress = input.changeAddress;
    }
    if (typeof input.lockUnspents === "boolean") {
      options.lockUnspents = input.lockUnspents;
    }
    if (typeof input.feeRateSatPerVb === "number" && Number.isFinite(input.feeRateSatPerVb)) {
      options.fee_rate = satPerVbToBtcPerKvB(input.feeRateSatPerVb);
    }

    const funded = await this.call<BtcFundedPsbtResult>("walletcreatefundedpsbt", [
      [],
      outputs,
      input.locktime ?? 0,
      options,
      true
    ]);

    if (!funded.psbt) {
      throw new ExternalConnectorError({
        connector: "btc",
        code: "INVALID_RESPONSE",
        method: "walletcreatefundedpsbt",
        message: "walletcreatefundedpsbt returned empty psbt",
        details: funded
      });
    }

    return {
      psbt: funded.psbt,
      feeSats: funded.fee !== undefined ? btcNumberToSats(funded.fee) : undefined,
      changePosition: funded.changepos,
      warnings: funded.warnings
    };
  }

  async broadcastSignedTx(signedRawTxHex: string): Promise<BtcBroadcastResult> {
    const txid = await this.call<string>("sendrawtransaction", [signedRawTxHex]);
    return {
      txid,
      status: "submitted"
    };
  }

  async getTxStatus(txid: string): Promise<BtcTxStatusResult> {
    try {
      const tx = await this.call<{
        confirmations?: number;
      }>("getrawtransaction", [txid, true]);
      const confirmations = Number(tx?.confirmations ?? 0);
      if (Number.isFinite(confirmations) && confirmations > 0) {
        return { status: "confirmed", tx };
      }
      if (Number.isFinite(confirmations) && confirmations < 0) {
        return { status: "failed", tx };
      }
      return { status: "pending", tx };
    } catch (err) {
      if (!isRpcNotFound(err)) {
        throw err;
      }
    }

    try {
      const mempool = await this.call("getmempoolentry", [txid]);
      return { status: "pending", mempool };
    } catch (err) {
      if (isRpcNotFound(err)) {
        return { status: "submitted" };
      }
      throw err;
    }
  }
}

function normalizeSats(value: string): bigint {
  const x = value.trim().toLowerCase();
  if (!x) {
    return 0n;
  }
  const n = x.startsWith("0x") ? BigInt(x) : BigInt(x);
  if (n < 0) {
    throw new ExternalConnectorError({
      connector: "btc",
      code: "INVALID_RESPONSE",
      method: "normalizeSats",
      message: "negative sats not allowed",
      details: value
    });
  }
  return n;
}

function satsToBtcNumber(sats: bigint): number {
  return Number(satsToBtcDecimal(sats));
}

function satsToBtcDecimal(sats: bigint): string {
  const whole = sats / 100_000_000n;
  const frac = sats % 100_000_000n;
  const fracRaw = frac.toString().padStart(8, "0");
  const fracTrimmed = fracRaw.replace(/0+$/, "");
  if (!fracTrimmed) {
    return `${whole.toString()}.0`;
  }
  return `${whole.toString()}.${fracTrimmed}`;
}

function btcNumberToSats(value: number): string {
  if (!Number.isFinite(value) || value < 0) {
    return "0";
  }
  return Math.round(value * 100_000_000).toString();
}

function satPerVbToBtcPerKvB(feeRateSatPerVb: number): number {
  return (feeRateSatPerVb * 1000) / 100_000_000;
}

function isRpcNotFound(err: unknown): boolean {
  if (!(err instanceof ExternalConnectorError)) {
    return false;
  }
  if (err.code !== "RPC_ERROR") {
    return false;
  }
  const rpcCode = (err.details as { code?: unknown } | undefined)?.code;
  return rpcCode === -5 || rpcCode === -8 || rpcCode === -32601;
}
