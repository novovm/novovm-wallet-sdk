import { ExternalConnectorError } from "./external_connector_error";

export interface ExternalTronRpcConnectorOptions {
  endpoint: string;
  headers?: Record<string, string>;
}

export interface TronFeeSuggestion {
  energyPriceSun?: string;
  bandwidthPriceSun?: string;
}

export interface TronUnsignedTransfer {
  txid?: string;
  rawDataHex?: string;
  rawData?: unknown;
  visible?: boolean;
}

export interface TronBroadcastResult {
  txid: string;
  status: "submitted";
  raw?: unknown;
}

export interface TronTxStatusResult {
  status: "submitted" | "pending" | "confirmed" | "failed";
  tx?: unknown;
  receipt?: unknown;
}

export class ExternalTronRpcConnector {
  private endpoint: string;
  private headers: Record<string, string>;

  constructor(options: ExternalTronRpcConnectorOptions) {
    this.endpoint = options.endpoint.replace(/\/+$/, "");
    this.headers = options.headers ?? {};
  }

  private async post<T = unknown>(path: string, payload: unknown): Promise<T> {
    const method = path;
    let resp: Response;
    try {
      resp = await fetch(`${this.endpoint}${path}`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...this.headers
        },
        body: JSON.stringify(payload)
      });
    } catch (err) {
      throw new ExternalConnectorError({
        connector: "tron",
        code: "TRANSPORT_ERROR",
        method,
        message: `transport error while calling ${path}`,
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
        connector: "tron",
        code: "HTTP_ERROR",
        method,
        message: `http status ${resp.status} while calling ${path}`,
        details: {
          status: resp.status,
          statusText: resp.statusText,
          body: bodyText
        }
      });
    }

    let body: T;
    try {
      body = (await resp.json()) as T;
    } catch (err) {
      throw new ExternalConnectorError({
        connector: "tron",
        code: "INVALID_RESPONSE",
        method,
        message: `invalid json response for ${path}`,
        details: err
      });
    }
    return body;
  }

  async getNodeInfo(): Promise<unknown> {
    return this.post("/wallet/getnodeinfo", {});
  }

  async getBalance(ownerAddress: string): Promise<string> {
    const out = await this.post<{ balance?: number | string }>("/wallet/getaccount", {
      address: ownerAddress,
      visible: true
    });
    return String(out.balance ?? 0);
  }

  async getFeeSuggestion(): Promise<TronFeeSuggestion> {
    try {
      const out = await this.post<Array<{ key?: string; value?: number }>>(
        "/wallet/getchainparameters",
        {}
      );
      const energy = out.find((x) => x.key === "getEnergyFee")?.value;
      const bandwidth = out.find((x) => x.key === "getTransactionFee")?.value;
      return {
        energyPriceSun: energy !== undefined ? String(energy) : undefined,
        bandwidthPriceSun: bandwidth !== undefined ? String(bandwidth) : undefined
      };
    } catch {
      return {};
    }
  }

  async buildUnsignedTransfer(input: {
    from: string;
    to: string;
    amountSun: string;
    visible?: boolean;
  }): Promise<TronUnsignedTransfer> {
    const out = await this.post<{
      txID?: string;
      raw_data_hex?: string;
      raw_data?: unknown;
      visible?: boolean;
    }>("/wallet/createtransaction", {
      owner_address: input.from,
      to_address: input.to,
      amount: normalizeSun(input.amountSun),
      visible: input.visible ?? true
    });

    if (!out.txID && !out.raw_data_hex && !out.raw_data) {
      throw new ExternalConnectorError({
        connector: "tron",
        code: "INVALID_RESPONSE",
        method: "/wallet/createtransaction",
        message: "invalid transaction payload from createtransaction",
        details: out
      });
    }

    return {
      txid: out.txID,
      rawDataHex: out.raw_data_hex,
      rawData: out.raw_data,
      visible: out.visible
    };
  }

  async broadcastSignedTx(signedTxJson: string): Promise<TronBroadcastResult> {
    const payload = tryParseJson(signedTxJson) ?? { raw_data_hex: signedTxJson };
    const out = await this.post<{
      result?: boolean;
      txid?: string;
      txID?: string;
      code?: string;
      message?: string;
    }>("/wallet/broadcasttransaction", payload);

    if (out.result === false) {
      throw new ExternalConnectorError({
        connector: "tron",
        code: "RPC_ERROR",
        method: "/wallet/broadcasttransaction",
        message: out.code ?? out.message ?? "tron broadcast failed",
        details: out
      });
    }

    const txid = out.txid ?? out.txID;
    if (!txid) {
      throw new ExternalConnectorError({
        connector: "tron",
        code: "INVALID_RESPONSE",
        method: "/wallet/broadcasttransaction",
        message: "missing txid in broadcast result",
        details: out
      });
    }
    return {
      txid,
      status: "submitted",
      raw: out
    };
  }

  async getTxStatus(txid: string): Promise<TronTxStatusResult> {
    const tx = await this.post<Record<string, unknown>>("/wallet/gettransactionbyid", {
      value: txid
    });

    if (!tx || Object.keys(tx).length === 0) {
      return { status: "submitted" };
    }

    const receipt = await this.post<Record<string, unknown>>("/wallet/gettransactioninfobyid", {
      value: txid
    });

    const result = String(
      ((receipt as { receipt?: { result?: unknown } }).receipt?.result ??
        (tx as { ret?: Array<{ contractRet?: unknown }> }).ret?.[0]?.contractRet ??
        "")
    ).toUpperCase();

    if (!result) {
      return {
        status: "pending",
        tx,
        receipt: Object.keys(receipt).length > 0 ? receipt : undefined
      };
    }
    if (result === "SUCCESS") {
      return { status: "confirmed", tx, receipt };
    }
    return { status: "failed", tx, receipt };
  }
}

function normalizeSun(value: string): string {
  const x = value.trim();
  if (!x) {
    return "0";
  }
  const n = BigInt(x);
  if (n < 0n) {
    throw new ExternalConnectorError({
      connector: "tron",
      code: "INVALID_RESPONSE",
      method: "normalizeSun",
      message: "negative sun amount is not allowed",
      details: value
    });
  }
  return n.toString(10);
}

function tryParseJson(input: string): unknown | null {
  try {
    return JSON.parse(input);
  } catch {
    return null;
  }
}
