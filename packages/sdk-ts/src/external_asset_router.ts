import { ExternalConnectorError } from "./external_connector_error";
import { ExternalBtcRpcConnector } from "./external_btc_rpc_connector";
import { ExternalEvmRpcConnector } from "./external_evm_rpc_connector";
import { ExternalSolanaRpcConnector } from "./external_solana_rpc_connector";
import { ExternalTonRpcConnector } from "./external_ton_rpc_connector";
import { ExternalTronRpcConnector } from "./external_tron_rpc_connector";

export type ExternalConnectorKind = "evm" | "btc" | "solana" | "ton" | "tron";

export interface ExternalBalanceQuery {
  connector: ExternalConnectorKind;
  chain: string;
  assetId: string;
  owner: string;
}

export interface ExternalUnsignedTransferBuildInput {
  connector: ExternalConnectorKind;
  chain: string;
  assetId: string;
  from: string;
  to: string;
  amount: string;
}

export interface ExternalUnsignedTransferResult {
  connector: ExternalConnectorKind;
  chain: string;
  payloadFormat: string;
  unsignedPayload: string;
  signIntentId: string;
  raw?: unknown;
}

export interface ExternalBroadcastInput {
  connector: ExternalConnectorKind;
  chain: string;
  signedPayload: string;
}

export interface ExternalBroadcastResult {
  connector: ExternalConnectorKind;
  chain: string;
  txHash: string;
  status: string;
  raw?: unknown;
}

export interface ExternalTxStatusQuery {
  connector: ExternalConnectorKind;
  chain: string;
  txHash: string;
}

export interface ExternalTxStatusResult {
  connector: ExternalConnectorKind;
  chain: string;
  txHash: string;
  status: string;
  receipt?: unknown;
  raw?: unknown;
}

export interface ExternalAssetRouterOptions {
  evm?: ExternalEvmRpcConnector;
  btc?: ExternalBtcRpcConnector;
  solana?: ExternalSolanaRpcConnector;
  ton?: ExternalTonRpcConnector;
  tron?: ExternalTronRpcConnector;
}

export class ExternalAssetRouter {
  private evm?: ExternalEvmRpcConnector;
  private btc?: ExternalBtcRpcConnector;
  private solana?: ExternalSolanaRpcConnector;
  private ton?: ExternalTonRpcConnector;
  private tron?: ExternalTronRpcConnector;

  constructor(options: ExternalAssetRouterOptions) {
    this.evm = options.evm;
    this.btc = options.btc;
    this.solana = options.solana;
    this.ton = options.ton;
    this.tron = options.tron;
  }

  async getBalance(input: ExternalBalanceQuery): Promise<{ amount: string; raw?: unknown }> {
    switch (input.connector) {
      case "evm": {
        const evm = this.requireConnector("evm");
        const amount = await evm.getBalance(input.owner, "latest");
        return { amount, raw: { balanceHex: amount } };
      }
      case "btc": {
        const btc = this.requireConnector("btc");
        const amount = await btc.getAddressBalanceSats(input.owner);
        return { amount, raw: { balanceSats: amount } };
      }
      case "solana": {
        const solana = this.requireConnector("solana");
        const amount = await solana.getBalance(input.owner);
        return { amount, raw: { balanceLamports: amount } };
      }
      case "ton": {
        const ton = this.requireConnector("ton");
        const amount = await ton.getAddressBalance(input.owner);
        return { amount, raw: { balanceNano: amount } };
      }
      case "tron": {
        const tron = this.requireConnector("tron");
        const amount = await tron.getBalance(input.owner);
        return { amount, raw: { balanceSun: amount } };
      }
      default:
        return this.unsupportedConnector(input.connector);
    }
  }

  async buildUnsignedTransfer(
    input: ExternalUnsignedTransferBuildInput
  ): Promise<ExternalUnsignedTransferResult> {
    const signIntentId = newExternalSignIntentId(input.connector);
    switch (input.connector) {
      case "evm": {
        const evm = this.requireConnector("evm");
        const raw = await evm.buildUnsignedTransfer({
          from: input.from,
          to: input.to,
          amountWei: input.amount
        });
        return {
          connector: input.connector,
          chain: input.chain,
          payloadFormat: "evm_unsigned_tx_json_v1",
          unsignedPayload: JSON.stringify(raw),
          signIntentId,
          raw
        };
      }
      case "btc": {
        const btc = this.requireConnector("btc");
        const raw = await btc.buildUnsignedTransfer({
          toAddress: input.to,
          amountSats: input.amount,
          changeAddress: input.from
        });
        return {
          connector: input.connector,
          chain: input.chain,
          payloadFormat: "btc_psbt_v1",
          unsignedPayload: raw.psbt,
          signIntentId,
          raw
        };
      }
      case "solana": {
        const solana = this.requireConnector("solana");
        const raw = await solana.buildUnsignedTransfer({
          fromPubkey: input.from,
          toPubkey: input.to,
          lamports: input.amount
        });
        return {
          connector: input.connector,
          chain: input.chain,
          payloadFormat: "solana_unsigned_tx_json_v1",
          unsignedPayload: JSON.stringify(raw),
          signIntentId,
          raw
        };
      }
      case "ton": {
        const ton = this.requireConnector("ton");
        const raw = await ton.buildUnsignedTransfer({
          from: input.from,
          to: input.to,
          amountNano: input.amount
        });
        return {
          connector: input.connector,
          chain: input.chain,
          payloadFormat: "ton_unsigned_transfer_json_v1",
          unsignedPayload: JSON.stringify(raw),
          signIntentId,
          raw
        };
      }
      case "tron": {
        const tron = this.requireConnector("tron");
        const raw = await tron.buildUnsignedTransfer({
          from: input.from,
          to: input.to,
          amountSun: input.amount
        });
        return {
          connector: input.connector,
          chain: input.chain,
          payloadFormat: "tron_unsigned_tx_json_v1",
          unsignedPayload: JSON.stringify(raw),
          signIntentId,
          raw
        };
      }
      default:
        return this.unsupportedConnector(input.connector);
    }
  }

  async broadcastSignedTx(input: ExternalBroadcastInput): Promise<ExternalBroadcastResult> {
    switch (input.connector) {
      case "evm": {
        const evm = this.requireConnector("evm");
        const raw = await evm.broadcastSignedTx(input.signedPayload);
        return {
          connector: input.connector,
          chain: input.chain,
          txHash: raw.txHash,
          status: raw.status,
          raw
        };
      }
      case "btc": {
        const btc = this.requireConnector("btc");
        const raw = await btc.broadcastSignedTx(input.signedPayload);
        return {
          connector: input.connector,
          chain: input.chain,
          txHash: raw.txid,
          status: raw.status,
          raw
        };
      }
      case "solana": {
        const solana = this.requireConnector("solana");
        const raw = await solana.broadcastSignedTx(input.signedPayload);
        return {
          connector: input.connector,
          chain: input.chain,
          txHash: raw.signature,
          status: raw.status,
          raw
        };
      }
      case "ton": {
        const ton = this.requireConnector("ton");
        const raw = await ton.broadcastSignedTx(input.signedPayload);
        return {
          connector: input.connector,
          chain: input.chain,
          txHash: raw.hash,
          status: raw.status,
          raw
        };
      }
      case "tron": {
        const tron = this.requireConnector("tron");
        const raw = await tron.broadcastSignedTx(input.signedPayload);
        return {
          connector: input.connector,
          chain: input.chain,
          txHash: raw.txid,
          status: raw.status,
          raw
        };
      }
      default:
        return this.unsupportedConnector(input.connector);
    }
  }

  async getTxStatus(input: ExternalTxStatusQuery): Promise<ExternalTxStatusResult> {
    switch (input.connector) {
      case "evm": {
        const evm = this.requireConnector("evm");
        const raw = await evm.getTxStatus(input.txHash);
        return {
          connector: input.connector,
          chain: input.chain,
          txHash: input.txHash,
          status: raw.status,
          receipt: raw.receipt,
          raw
        };
      }
      case "btc": {
        const btc = this.requireConnector("btc");
        const raw = await btc.getTxStatus(input.txHash);
        return {
          connector: input.connector,
          chain: input.chain,
          txHash: input.txHash,
          status: raw.status,
          receipt: raw.tx ?? raw.mempool,
          raw
        };
      }
      case "solana": {
        const solana = this.requireConnector("solana");
        const raw = await solana.getTxStatus(input.txHash);
        return {
          connector: input.connector,
          chain: input.chain,
          txHash: input.txHash,
          status: raw.status,
          receipt: raw.transaction ?? raw.signatureStatus,
          raw
        };
      }
      case "ton": {
        const ton = this.requireConnector("ton");
        const raw = await ton.getTxStatus(input.txHash);
        return {
          connector: input.connector,
          chain: input.chain,
          txHash: input.txHash,
          status: raw.status,
          receipt: raw.tx,
          raw
        };
      }
      case "tron": {
        const tron = this.requireConnector("tron");
        const raw = await tron.getTxStatus(input.txHash);
        return {
          connector: input.connector,
          chain: input.chain,
          txHash: input.txHash,
          status: raw.status,
          receipt: raw.receipt ?? raw.tx,
          raw
        };
      }
      default:
        return this.unsupportedConnector(input.connector);
    }
  }

  private requireConnector<T extends ExternalConnectorKind>(
    connector: T
  ): ConnectorByKind[T] {
    if (connector === "evm") {
      if (!this.evm) {
        this.throwUnsupported("evm");
      }
      return this.evm as ConnectorByKind[T];
    }
    if (connector === "btc") {
      if (!this.btc) {
        this.throwUnsupported("btc");
      }
      return this.btc as ConnectorByKind[T];
    }
    if (connector === "solana") {
      if (!this.solana) {
        this.throwUnsupported("solana");
      }
      return this.solana as ConnectorByKind[T];
    }
    if (connector === "ton") {
      if (!this.ton) {
        this.throwUnsupported("ton");
      }
      return this.ton as ConnectorByKind[T];
    }
    if (!this.tron) {
      this.throwUnsupported("tron");
    }
    return this.tron as ConnectorByKind[T];
  }

  private unsupportedConnector(connector: never): never {
    this.throwUnsupported(String(connector));
  }

  private throwUnsupported(connector: string): never {
    throw new ExternalConnectorError({
      connector,
      code: "UNSUPPORTED",
      message: `external connector '${connector}' is not configured`
    });
  }
}

type ConnectorByKind = {
  evm: ExternalEvmRpcConnector;
  btc: ExternalBtcRpcConnector;
  solana: ExternalSolanaRpcConnector;
  ton: ExternalTonRpcConnector;
  tron: ExternalTronRpcConnector;
};

function newExternalSignIntentId(connector: ExternalConnectorKind): string {
  return `ext_${connector}_${Date.now()}`;
}
