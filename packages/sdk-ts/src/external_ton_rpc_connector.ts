import { ExternalConnectorError } from "./external_connector_error";

export interface ExternalTonRpcConnectorOptions {
  endpoint: string;
  headers?: Record<string, string>;
}

export interface TonFeeSuggestion {
  forwardFeeNano: string;
  gasFeeNano?: string;
}

export interface TonUnsignedTransfer {
  from: string;
  to: string;
  amountNano: string;
  seqno: number;
  expireAt: number;
  payloadBoc?: string;
  feeSuggestion?: TonFeeSuggestion;
}

export interface TonBroadcastResult {
  hash: string;
  status: "submitted";
}

export interface TonTxStatusResult {
  status: "submitted" | "pending" | "confirmed" | "failed";
  tx?: unknown;
}

interface JsonRpcEnvelope<T> {
  jsonrpc: string;
  id: number;
  result?: T;
  error?: { code: number; message: string };
}

export class ExternalTonRpcConnector {
  private endpoint: string;
  private headers: Record<string, string>;
  private requestSeq = 1;

  constructor(options: ExternalTonRpcConnectorOptions) {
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
          jsonrpc: "2.0",
          id,
          method,
          params
        })
      });
    } catch (err) {
      throw new ExternalConnectorError({
        connector: "ton",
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
        connector: "ton",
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
        connector: "ton",
        code: "INVALID_RESPONSE",
        method,
        message: `invalid json response for ${method}`,
        details: err
      });
    }

    if (body.error) {
      throw new ExternalConnectorError({
        connector: "ton",
        code: "RPC_ERROR",
        method,
        message: `rpc error ${body.error.code}: ${body.error.message}`,
        details: body.error
      });
    }

    if (!Object.prototype.hasOwnProperty.call(body, "result")) {
      throw new ExternalConnectorError({
        connector: "ton",
        code: "INVALID_RESPONSE",
        method,
        message: `missing result field for ${method}`,
        details: body
      });
    }

    return body.result as T;
  }

  async getMasterchainInfo(): Promise<unknown> {
    return this.call("getMasterchainInfo", []);
  }

  async getAddressBalance(address: string): Promise<string> {
    const out = await this.call<{ balance?: string | number } | string | number>(
      "getAddressBalance",
      [address]
    );
    if (typeof out === "string" || typeof out === "number") {
      return String(out);
    }
    return String(out.balance ?? "0");
  }

  async getAddressSeqno(address: string): Promise<number> {
    const out = await this.call<{ seqno?: number | string } | number | string>("getAddressSeqno", [
      address
    ]);
    if (typeof out === "number") {
      return out;
    }
    if (typeof out === "string") {
      return Number.parseInt(out, 10) || 0;
    }
    return Number(out.seqno ?? 0);
  }

  async getFeeSuggestion(): Promise<TonFeeSuggestion> {
    try {
      const out = await this.call<{ forwardFeeNano?: string; gasFeeNano?: string }>(
        "estimateTransferFee",
        []
      );
      return {
        forwardFeeNano: out.forwardFeeNano ?? "2000000",
        gasFeeNano: out.gasFeeNano
      };
    } catch {
      return {
        forwardFeeNano: "2000000"
      };
    }
  }

  async buildUnsignedTransfer(input: {
    from: string;
    to: string;
    amountNano: string;
    seqno?: number;
    expireAt?: number;
    payloadBoc?: string;
  }): Promise<TonUnsignedTransfer> {
    const seqno = input.seqno ?? (await this.getAddressSeqno(input.from));
    const feeSuggestion = await this.getFeeSuggestion();
    return {
      from: input.from,
      to: input.to,
      amountNano: normalizeNano(input.amountNano),
      seqno,
      expireAt: input.expireAt ?? Math.floor(Date.now() / 1000) + 300,
      payloadBoc: input.payloadBoc,
      feeSuggestion
    };
  }

  async broadcastSignedTx(signedBocBase64: string): Promise<TonBroadcastResult> {
    const out = await this.call<string | { hash?: string }>("sendBoc", [signedBocBase64]);
    const hash = typeof out === "string" ? out : out.hash;
    if (!hash) {
      throw new ExternalConnectorError({
        connector: "ton",
        code: "INVALID_RESPONSE",
        method: "sendBoc",
        message: "missing tx hash from sendBoc",
        details: out
      });
    }
    return {
      hash,
      status: "submitted"
    };
  }

  async getTxStatus(txHash: string): Promise<TonTxStatusResult> {
    let tx: unknown;
    try {
      tx = await this.call("getTransaction", [txHash]);
    } catch (err) {
      if (isTonNotFound(err)) {
        return { status: "submitted" };
      }
      throw err;
    }
    const state = extractTonStatus(tx);
    return {
      status: state,
      tx
    };
  }
}

function normalizeNano(value: string): string {
  const x = value.trim();
  if (!x) {
    return "0";
  }
  const n = BigInt(x);
  if (n < 0n) {
    throw new ExternalConnectorError({
      connector: "ton",
      code: "INVALID_RESPONSE",
      method: "normalizeNano",
      message: "negative nano amount is not allowed",
      details: value
    });
  }
  return n.toString(10);
}

function extractTonStatus(tx: unknown): TonTxStatusResult["status"] {
  const state = String((tx as { status?: unknown } | undefined)?.status ?? "").toLowerCase();
  if (state === "finalized" || state === "confirmed" || state === "applied") {
    return "confirmed";
  }
  if (state === "failed" || state === "rejected") {
    return "failed";
  }
  if (state) {
    return "pending";
  }
  return "pending";
}

function isTonNotFound(err: unknown): boolean {
  if (!(err instanceof ExternalConnectorError)) {
    return false;
  }
  if (err.code !== "RPC_ERROR") {
    return false;
  }
  const rpcCode = (err.details as { code?: unknown } | undefined)?.code;
  return rpcCode === -32000 || rpcCode === -32602 || rpcCode === -32601;
}
