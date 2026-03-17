import { ExternalConnectorError } from "./external_connector_error";

export interface ExternalSolanaRpcConnectorOptions {
  endpoint: string;
  headers?: Record<string, string>;
  commitment?: "processed" | "confirmed" | "finalized";
}

export interface SolanaFeeSuggestion {
  lamportsPerSignature: string;
  recentBlockhash?: string;
  lastValidBlockHeight?: number;
  prioritizationFeeLamports?: string;
}

export interface SolanaUnsignedTransferInput {
  fromPubkey: string;
  toPubkey: string;
  lamports: string;
  recentBlockhash?: string;
  feePayer?: string;
}

export interface SolanaUnsignedTransfer {
  feePayer: string;
  recentBlockhash: string;
  instructions: Array<{
    programId: string;
    accounts: Array<{ pubkey: string; isSigner: boolean; isWritable: boolean }>;
    dataLayout: {
      instruction: "transfer";
      lamports: string;
    };
  }>;
}

export interface SolanaBroadcastResult {
  signature: string;
  status: "submitted";
}

export interface SolanaTxStatusResult {
  status: "submitted" | "pending" | "confirmed" | "failed";
  signatureStatus?: unknown;
  transaction?: unknown;
}

interface JsonRpcEnvelope<T> {
  jsonrpc: string;
  id: number;
  result?: T;
  error?: { code: number; message: string };
}

interface SolanaLatestBlockhashResult {
  value?: {
    blockhash?: string;
    lastValidBlockHeight?: number;
  };
}

interface SolanaFeesResult {
  value?: {
    feeCalculator?: {
      lamportsPerSignature?: number;
    };
  };
}

interface SolanaPrioritizationFee {
  prioritizationFee?: number;
}

interface SolanaSignatureStatusesResult {
  value?: Array<{
    confirmationStatus?: "processed" | "confirmed" | "finalized";
    confirmations?: number | null;
    err?: unknown;
  } | null>;
}

export class ExternalSolanaRpcConnector {
  private endpoint: string;
  private headers: Record<string, string>;
  private commitment: "processed" | "confirmed" | "finalized";
  private requestSeq = 1;

  constructor(options: ExternalSolanaRpcConnectorOptions) {
    this.endpoint = options.endpoint;
    this.headers = options.headers ?? {};
    this.commitment = options.commitment ?? "confirmed";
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
        connector: "solana",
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
        connector: "solana",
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
        connector: "solana",
        code: "INVALID_RESPONSE",
        method,
        message: `invalid json response for ${method}`,
        details: err
      });
    }

    if (body.error) {
      throw new ExternalConnectorError({
        connector: "solana",
        code: "RPC_ERROR",
        method,
        message: `rpc error ${body.error.code}: ${body.error.message}`,
        details: body.error
      });
    }

    if (!Object.prototype.hasOwnProperty.call(body, "result")) {
      throw new ExternalConnectorError({
        connector: "solana",
        code: "INVALID_RESPONSE",
        method,
        message: `missing result field for ${method}`,
        details: body
      });
    }
    return body.result as T;
  }

  async getVersion(): Promise<unknown> {
    return this.call("getVersion", []);
  }

  async getSlot(): Promise<number> {
    return this.call<number>("getSlot", [{ commitment: this.commitment }]);
  }

  async getBalance(pubkey: string): Promise<string> {
    const out = await this.call<{ value?: number }>("getBalance", [
      pubkey,
      { commitment: this.commitment }
    ]);
    return String(out.value ?? 0);
  }

  async getLatestBlockhash(): Promise<{
    blockhash: string;
    lastValidBlockHeight?: number;
  }> {
    const out = await this.call<SolanaLatestBlockhashResult>("getLatestBlockhash", [
      { commitment: this.commitment }
    ]);
    const blockhash = out.value?.blockhash;
    if (!blockhash) {
      throw new ExternalConnectorError({
        connector: "solana",
        code: "INVALID_RESPONSE",
        method: "getLatestBlockhash",
        message: "missing blockhash in response",
        details: out
      });
    }
    return {
      blockhash,
      lastValidBlockHeight: out.value?.lastValidBlockHeight
    };
  }

  async getFeeSuggestion(): Promise<SolanaFeeSuggestion> {
    const latest = await this.getLatestBlockhash();
    let lamportsPerSignature = 5000;
    try {
      const fees = await this.call<SolanaFeesResult>("getFees", [{ commitment: this.commitment }]);
      lamportsPerSignature = fees.value?.feeCalculator?.lamportsPerSignature ?? lamportsPerSignature;
    } catch (_err) {
      lamportsPerSignature = 5000;
    }

    let prioritizationFeeLamports: string | undefined;
    try {
      const prio = await this.call<SolanaPrioritizationFee[]>("getRecentPrioritizationFees", []);
      const maxPrio = prio.reduce((acc, x) => Math.max(acc, x.prioritizationFee ?? 0), 0);
      if (maxPrio > 0) {
        prioritizationFeeLamports = String(maxPrio);
      }
    } catch (_err) {
      prioritizationFeeLamports = undefined;
    }

    return {
      lamportsPerSignature: String(lamportsPerSignature),
      recentBlockhash: latest.blockhash,
      lastValidBlockHeight: latest.lastValidBlockHeight,
      prioritizationFeeLamports
    };
  }

  async buildUnsignedTransfer(input: SolanaUnsignedTransferInput): Promise<SolanaUnsignedTransfer> {
    const latest = input.recentBlockhash
      ? { blockhash: input.recentBlockhash }
      : await this.getLatestBlockhash();
    return {
      feePayer: input.feePayer ?? input.fromPubkey,
      recentBlockhash: latest.blockhash,
      instructions: [
        {
          programId: "11111111111111111111111111111111",
          accounts: [
            {
              pubkey: input.fromPubkey,
              isSigner: true,
              isWritable: true
            },
            {
              pubkey: input.toPubkey,
              isSigner: false,
              isWritable: true
            }
          ],
          dataLayout: {
            instruction: "transfer",
            lamports: normalizeLamports(input.lamports)
          }
        }
      ]
    };
  }

  async broadcastSignedTx(signedTxBase64: string): Promise<SolanaBroadcastResult> {
    const signature = await this.call<string>("sendTransaction", [
      signedTxBase64,
      {
        encoding: "base64",
        preflightCommitment: this.commitment,
        skipPreflight: false,
        maxRetries: 3
      }
    ]);
    return {
      signature,
      status: "submitted"
    };
  }

  async getTxStatus(signature: string): Promise<SolanaTxStatusResult> {
    const statuses = await this.call<SolanaSignatureStatusesResult>("getSignatureStatuses", [
      [signature],
      { searchTransactionHistory: true }
    ]);
    const status = statuses.value?.[0] ?? null;
    if (!status) {
      return { status: "submitted" };
    }
    if (status.err) {
      return { status: "failed", signatureStatus: status };
    }

    const conf = status.confirmationStatus;
    if (conf === "confirmed" || conf === "finalized") {
      let transaction: unknown;
      try {
        transaction = await this.call("getTransaction", [
          signature,
          {
            commitment: this.commitment,
            encoding: "jsonParsed",
            maxSupportedTransactionVersion: 0
          }
        ]);
      } catch (_err) {
        transaction = undefined;
      }
      return { status: "confirmed", signatureStatus: status, transaction };
    }
    return { status: "pending", signatureStatus: status };
  }
}

function normalizeLamports(value: string): string {
  const v = value.trim();
  if (!v) {
    return "0";
  }
  const n = BigInt(v);
  if (n < 0n) {
    throw new ExternalConnectorError({
      connector: "solana",
      code: "INVALID_RESPONSE",
      method: "normalizeLamports",
      message: "negative lamports are not allowed",
      details: value
    });
  }
  return n.toString(10);
}
