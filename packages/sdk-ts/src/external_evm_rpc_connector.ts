import { ExternalConnectorError } from "./external_connector_error";

export interface ExternalEvmRpcConnectorOptions {
  endpoint: string;
  headers?: Record<string, string>;
}

export interface EvmFeeSuggestion {
  gasLimit: string;
  maxFeePerGas: string;
  maxPriorityFeePerGas: string;
}

export interface EvmUnsignedTransfer {
  type: "0x2";
  chainId: string;
  nonce: string;
  to: string;
  value: string;
  gas: string;
  maxFeePerGas: string;
  maxPriorityFeePerGas: string;
  data: string;
  from?: string;
}

export interface EvmTxStatusResult {
  status: "submitted" | "pending" | "confirmed" | "failed";
  receipt?: unknown;
}

export type EvmAssetStandard = "native" | "erc20";

interface JsonRpcEnvelope<T> {
  jsonrpc: string;
  id: number;
  result?: T;
  error?: { code: number; message: string };
}

export class ExternalEvmRpcConnector {
  private endpoint: string;
  private headers: Record<string, string>;
  private requestSeq = 1;

  constructor(options: ExternalEvmRpcConnectorOptions) {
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
        connector: "evm",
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
        connector: "evm",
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
        connector: "evm",
        code: "INVALID_RESPONSE",
        method,
        message: `invalid json response for ${method}`,
        details: err
      });
    }

    if (body.error) {
      throw new ExternalConnectorError({
        connector: "evm",
        code: "RPC_ERROR",
        method,
        message: `rpc error ${body.error.code}: ${body.error.message}`,
        details: body.error
      });
    }

    if (!Object.prototype.hasOwnProperty.call(body, "result")) {
      throw new ExternalConnectorError({
        connector: "evm",
        code: "INVALID_RESPONSE",
        method,
        message: `missing result field for ${method}`,
        details: body
      });
    }

    return body.result as T;
  }

  async ethChainId(): Promise<string> {
    return this.call<string>("eth_chainId", []);
  }

  async getBalance(owner: string, blockTag: string = "latest"): Promise<string> {
    return this.call<string>("eth_getBalance", [owner, blockTag]);
  }

  async getErc20Balance(
    tokenAddress: string,
    owner: string,
    blockTag: string = "latest"
  ): Promise<string> {
    const callResult = await this.call<string>("eth_call", [
      {
        to: normalizeEvmAddress(tokenAddress),
        data: buildErc20BalanceOfCallData(owner)
      },
      blockTag
    ]);
    return parseQuantity(callResult).toString(10);
  }

  async getTransactionCount(owner: string, blockTag: string = "pending"): Promise<string> {
    return this.call<string>("eth_getTransactionCount", [owner, blockTag]);
  }

  async getFeeSuggestion(): Promise<EvmFeeSuggestion> {
    const [gasPriceHex, tipHex] = await Promise.all([
      this.call<string>("eth_gasPrice", []),
      this.call<string>("eth_maxPriorityFeePerGas", []).catch(() => "0x0")
    ]);
    const gasPrice = parseQuantity(gasPriceHex);
    const tip = parseQuantity(tipHex);
    const maxFee = gasPrice + tip;
    return {
      gasLimit: "0x5208",
      maxFeePerGas: toQuantity(maxFee),
      maxPriorityFeePerGas: toQuantity(tip)
    };
  }

  async buildUnsignedTransfer(input: {
    from?: string;
    to: string;
    amountWei: string;
    nonce?: string;
    chainId?: string;
    gasLimit?: string;
    maxFeePerGas?: string;
    maxPriorityFeePerGas?: string;
  }): Promise<EvmUnsignedTransfer> {
    const chainId = input.chainId ?? (await this.ethChainId());
    const nonce = input.nonce
      ? normalizeQuantity(input.nonce)
      : input.from
        ? await this.getTransactionCount(input.from, "pending")
        : "0x0";
    const fee = await this.getFeeSuggestion();
    return {
      type: "0x2",
      chainId: normalizeQuantity(chainId),
      nonce: normalizeQuantity(nonce),
      to: input.to,
      value: normalizeQuantity(input.amountWei),
      gas: normalizeQuantity(input.gasLimit ?? fee.gasLimit),
      maxFeePerGas: normalizeQuantity(input.maxFeePerGas ?? fee.maxFeePerGas),
      maxPriorityFeePerGas: normalizeQuantity(
        input.maxPriorityFeePerGas ?? fee.maxPriorityFeePerGas
      ),
      data: "0x",
      from: input.from
    };
  }

  async buildUnsignedErc20Transfer(input: {
    from?: string;
    tokenAddress: string;
    to: string;
    amountToken: string;
    nonce?: string;
    chainId?: string;
    gasLimit?: string;
    maxFeePerGas?: string;
    maxPriorityFeePerGas?: string;
  }): Promise<EvmUnsignedTransfer> {
    const chainId = input.chainId ?? (await this.ethChainId());
    const nonce = input.nonce
      ? normalizeQuantity(input.nonce)
      : input.from
        ? await this.getTransactionCount(input.from, "pending")
        : "0x0";
    const fee = await this.getFeeSuggestion();
    const transferData = buildErc20TransferCallData(input.to, input.amountToken);
    return {
      type: "0x2",
      chainId: normalizeQuantity(chainId),
      nonce: normalizeQuantity(nonce),
      to: normalizeEvmAddress(input.tokenAddress),
      value: "0x0",
      gas: normalizeQuantity(input.gasLimit ?? "0x186a0"),
      maxFeePerGas: normalizeQuantity(input.maxFeePerGas ?? fee.maxFeePerGas),
      maxPriorityFeePerGas: normalizeQuantity(
        input.maxPriorityFeePerGas ?? fee.maxPriorityFeePerGas
      ),
      data: transferData,
      from: input.from
    };
  }

  async broadcastSignedTx(signedRawTx: string): Promise<{ txHash: string; status: "submitted" }> {
    const txHash = await this.call<string>("eth_sendRawTransaction", [signedRawTx]);
    return {
      txHash,
      status: "submitted"
    };
  }

  async getTxStatus(txHash: string): Promise<EvmTxStatusResult> {
    const receipt = await this.call<{
      status?: string;
      blockNumber?: string;
    } | null>("eth_getTransactionReceipt", [txHash]);

    if (!receipt) {
      return { status: "pending" };
    }
    const normalized = (receipt.status ?? "").toLowerCase();
    if (normalized === "0x1" || normalized === "1" || receipt.blockNumber) {
      return { status: "confirmed", receipt };
    }
    if (normalized === "0x0" || normalized === "0") {
      return { status: "failed", receipt };
    }
    return { status: "pending", receipt };
  }
}

function parseQuantity(value: string): bigint {
  const x = normalizeQuantity(value);
  return BigInt(x);
}

function toQuantity(value: bigint): string {
  return `0x${value.toString(16)}`;
}

function normalizeQuantity(value: string): string {
  const v = value.trim().toLowerCase();
  if (!v) {
    return "0x0";
  }
  if (v.startsWith("0x")) {
    const body = v.slice(2).replace(/^0+/, "") || "0";
    return `0x${body}`;
  }
  return toQuantity(BigInt(v));
}

function normalizeEvmAddress(value: string): string {
  const v = value.trim();
  if (!/^0x[0-9a-fA-F]{40}$/.test(v)) {
    throw new Error(`invalid evm address: ${value}`);
  }
  return `0x${v.slice(2).toLowerCase()}`;
}

function encodeEvmAddressAsWord(value: string): string {
  return normalizeEvmAddress(value).slice(2).padStart(64, "0");
}

function encodeQuantityWord(value: string): string {
  return normalizeQuantity(value).slice(2).padStart(64, "0");
}

function buildErc20BalanceOfCallData(owner: string): string {
  return `0x70a08231${encodeEvmAddressAsWord(owner)}`;
}

function buildErc20TransferCallData(to: string, amountToken: string): string {
  return `0xa9059cbb${encodeEvmAddressAsWord(to)}${encodeQuantityWord(amountToken)}`;
}
