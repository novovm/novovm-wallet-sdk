import {
  AssetPortfolio,
  AssetTransferInput,
  BuiltTransfer,
  CoreUpgradePolicy,
  CoreUpdateCheckResult,
  DaoProposalSummary,
  DaoVoteReceipt,
  DexSwapQuote,
  DualTrackPrice,
  JsonRpcRequest,
  JsonRpcResponse,
  LocalDataProtectResult,
  LocalDataProtectionPolicy,
  LocalDataRecoverResult,
  LocalDataSeal,
  MethodDomain,
  KeyBackupPackage,
  KeyGenerateInput,
  KeyImportInput,
  KeyQuery,
  ManagedKeyMeta,
  PersonaBindInput,
  PersonaBinding,
  PersonaRef,
  ProgressEvent,
  ProgressHandler,
  TransferSubmitResult,
  TransferIntentSigner,
  TransferSignResult,
  UcaCreateInput,
  UcaProfile,
  UcaUpdateInput,
  UserChangePasswordInput,
  UserProfile,
  UserRegisterInput,
  UserUpdateProfileInput,
  ZkProofBundle
} from "./types";
import { UcaTransferPolicy, evaluateUcaTransferPolicy } from "./transfer_policy";
import { AccountManager } from "./account_manager";
import { KeyManager } from "./key_manager";
import { createTransferSignerFromKeyManager } from "./key_manager_signer";
import { LocalSecurityManager } from "./local_security";
import {
  createTransferSignerFromKeyLite,
  KeyLiteMode,
  KeyLiteModeSigner
} from "./key_lite_adapter";
import {
  CanonicalTxStatus,
  canonicalTxStatusLabel,
  mapRawTxStatusToCanonical
} from "./tx_status_mapping";
import { ExternalAssetRouter, ExternalConnectorKind } from "./external_asset_router";
import {
  executeOfflineUpdatePlan,
  OfflineUpdateExecutionResult,
  PrepareOfflineUpdatePlanInput,
  PreparedOfflineUpdatePlan,
  prepareOfflineUpdatePlan,
  UpdateActivationHooks
} from "./update_engine";

export interface RetryPolicy {
  maxAttempts?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  retryableStatusCodes?: number[];
}

export interface JsonRpcTransport {
  send(payload: JsonRpcRequest | JsonRpcRequest[]): Promise<unknown>;
}

export interface CircuitBreakerPolicy {
  failureThreshold?: number;
  openMs?: number;
}

export interface TxStatusUpdate {
  flowId: string;
  domain: "novovm_mainnet" | "evm_plugin" | "external_chain";
  chain: string;
  txHash: string;
  rawStatus: string;
  canonicalStatus: CanonicalTxStatus;
  statusLabel: string;
  receipt?: unknown;
  timestampMs: number;
}

export type TxStatusHandler = (event: TxStatusUpdate) => void;

export interface TxStatusSummary {
  rawStatus: string;
  canonicalStatus: CanonicalTxStatus;
  statusLabel: string;
  receipt?: unknown;
}

export interface WalletSdkClientOptions {
  endpoint?: string;
  rpcTransport?: JsonRpcTransport;
  headers?: Record<string, string>;
  externalRouter?: ExternalAssetRouter;
  accountManager?: AccountManager;
  keyManager?: KeyManager;
  localSecurityManager?: LocalSecurityManager;
  ucaTransferPolicyResolver?: (
    ucaId: string
  ) => Promise<UcaTransferPolicy | undefined> | UcaTransferPolicy | undefined;
  retryPolicy?: RetryPolicy;
  circuitBreakerPolicy?: CircuitBreakerPolicy;
}

export class WalletSdkClient {
  private endpoint?: string;
  private rpcTransport?: JsonRpcTransport;
  private headers: Record<string, string>;
  private externalRouter?: ExternalAssetRouter;
  private accountManager?: AccountManager;
  private keyManager?: KeyManager;
  private localSecurityManager?: LocalSecurityManager;
  private ucaTransferPolicyResolver?: (
    ucaId: string
  ) => Promise<UcaTransferPolicy | undefined> | UcaTransferPolicy | undefined;
  private retryPolicy: Required<RetryPolicy>;
  private circuitBreakerPolicy: Required<CircuitBreakerPolicy>;
  private consecutiveFailures = 0;
  private circuitOpenUntilMs = 0;
  private requestSeq = 1;

  constructor(options: WalletSdkClientOptions) {
    this.endpoint = options.endpoint;
    this.rpcTransport = options.rpcTransport;
    this.headers = options.headers ?? {};
    this.externalRouter = options.externalRouter;
    this.accountManager = options.accountManager;
    this.keyManager = options.keyManager;
    this.localSecurityManager = options.localSecurityManager;
    this.ucaTransferPolicyResolver = options.ucaTransferPolicyResolver;
    this.retryPolicy = {
      maxAttempts: Math.max(1, options.retryPolicy?.maxAttempts ?? 2),
      baseDelayMs: Math.max(50, options.retryPolicy?.baseDelayMs ?? 150),
      maxDelayMs: Math.max(100, options.retryPolicy?.maxDelayMs ?? 1500),
      retryableStatusCodes: options.retryPolicy?.retryableStatusCodes ?? [408, 425, 429, 500, 502, 503, 504]
    };
    this.circuitBreakerPolicy = {
      failureThreshold: Math.max(1, options.circuitBreakerPolicy?.failureThreshold ?? 5),
      openMs: Math.max(1000, options.circuitBreakerPolicy?.openMs ?? 10_000)
    };
  }

  setExternalRouter(router?: ExternalAssetRouter): void {
    this.externalRouter = router;
  }

  setEndpoint(endpoint?: string): void {
    this.endpoint = endpoint;
  }

  setRpcTransport(transport?: JsonRpcTransport): void {
    this.rpcTransport = transport;
  }

  setAccountManager(mgr?: AccountManager): void {
    this.accountManager = mgr;
  }

  setKeyManager(mgr?: KeyManager): void {
    this.keyManager = mgr;
  }

  setLocalSecurityManager(mgr?: LocalSecurityManager): void {
    this.localSecurityManager = mgr;
  }

  setUcaTransferPolicyResolver(
    resolver?: (
      ucaId: string
    ) => Promise<UcaTransferPolicy | undefined> | UcaTransferPolicy | undefined
  ): void {
    this.ucaTransferPolicyResolver = resolver;
  }

  private emitProgress(
    handler: ProgressHandler | undefined,
    event: Omit<ProgressEvent, "timestampMs">
  ): void {
    if (!handler) {
      return;
    }
    handler({
      ...event,
      timestampMs: Date.now()
    });
  }

  private emitStatus(
    handler: TxStatusHandler | undefined,
    event: Omit<TxStatusUpdate, "timestampMs">
  ): void {
    if (!handler) {
      return;
    }
    handler({
      ...event,
      timestampMs: Date.now()
    });
  }

  private buildTxStatusSummary(input: {
    status?: string;
    receipt?: unknown;
    fallbackRawStatus?: string;
  }): TxStatusSummary {
    const rawStatus = input.status ?? input.fallbackRawStatus ?? "unknown";
    const canonicalStatus = mapRawTxStatusToCanonical({
      status: rawStatus,
      receipt: input.receipt
    });
    const statusLabel = canonicalTxStatusLabel(canonicalStatus);
    return {
      rawStatus,
      canonicalStatus,
      statusLabel,
      receipt: input.receipt
    };
  }

  private newFlowId(prefix: string): string {
    return `${prefix}-${Date.now()}-${this.requestSeq}`;
  }

  private toExternalConnectorKind(connector: string): ExternalConnectorKind {
    const normalized = connector.trim().toLowerCase();
    if (
      normalized === "evm" ||
      normalized === "btc" ||
      normalized === "solana" ||
      normalized === "ton" ||
      normalized === "tron"
    ) {
      return normalized;
    }
    throw new Error(
      `unsupported external connector '${connector}', expected one of: evm|btc|solana|ton|tron`
    );
  }

  private toErrorMessage(err: unknown): string {
    if (err instanceof Error) {
      return err.message;
    }
    return String(err);
  }

  private requireLocalSecret(name: string, value?: string): string {
    const v = value?.trim();
    if (!v) {
      throw new Error(`${name} is required in local mode`);
    }
    return v;
  }

  private paginateByOffset<T>(items: T[], input?: { cursor?: string; limit?: number }): T[] {
    const start = Math.max(0, Number.parseInt(input?.cursor ?? "0", 10) || 0);
    const limit = input?.limit !== undefined ? Math.max(1, input.limit) : items.length;
    return items.slice(start, start + limit);
  }

  private resolveDefaultPersonaAddress(input: {
    ucaId: string;
    domain: "novovm_mainnet" | "evm_plugin";
    chain: string;
  }): string {
    if (!this.accountManager) {
      throw new Error("accountManager is required in local signer mode");
    }
    const personas = this.accountManager.listPersonas({
      ucaId: input.ucaId,
      domain: input.domain,
      chainId: input.chain
    });
    const selected = personas.find((x) => x.isDefault) ?? personas[0];
    if (!selected) {
      throw new Error(
        `no persona bound for uca=${input.ucaId}, domain=${input.domain}, chain=${input.chain}`
      );
    }
    return selected.address;
  }

  private checkCircuitBeforeCall(methodHint: string): void {
    const now = Date.now();
    if (this.circuitOpenUntilMs > now) {
      throw new Error(
        `wallet sdk circuit open until ${new Date(this.circuitOpenUntilMs).toISOString()}`
      );
    }
  }

  private recordRequestSuccess(): void {
    this.consecutiveFailures = 0;
  }

  private recordRequestFailure(): void {
    this.consecutiveFailures += 1;
    if (this.consecutiveFailures >= this.circuitBreakerPolicy.failureThreshold) {
      this.circuitOpenUntilMs = Date.now() + this.circuitBreakerPolicy.openMs;
      this.consecutiveFailures = 0;
    }
  }

  private isRetryableError(err: unknown): boolean {
    const x = err as { retryable?: unknown; statusCode?: unknown } | undefined;
    if (x?.retryable === true) {
      return true;
    }
    if (typeof x?.statusCode === "number") {
      return this.retryPolicy.retryableStatusCodes.includes(x.statusCode);
    }
    return false;
  }

  private async postJsonWithResilience(payload: unknown, methodHint: string): Promise<unknown> {
    this.checkCircuitBeforeCall(methodHint);
    const attempts = this.retryPolicy.maxAttempts;

    let lastErr: unknown;
    for (let attempt = 1; attempt <= attempts; attempt += 1) {
      try {
        if (this.rpcTransport) {
          const body = await this.rpcTransport.send(
            payload as JsonRpcRequest | JsonRpcRequest[]
          );
          this.recordRequestSuccess();
          return body;
        }
        if (!this.endpoint) {
          throw new Error(
            `rpc transport is not configured for ${methodHint} (set endpoint or rpcTransport)`
          );
        }
        const resp = await fetch(this.endpoint, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            ...this.headers
          },
          body: JSON.stringify(payload)
        });
        if (!resp.ok) {
          const err = new Error(
            `http status ${resp.status} for ${methodHint}`
          ) as Error & { statusCode?: number; retryable?: boolean };
          err.statusCode = resp.status;
          err.retryable = this.retryPolicy.retryableStatusCodes.includes(resp.status);
          throw err;
        }
        const body = await resp.json();
        this.recordRequestSuccess();
        return body;
      } catch (err) {
        this.recordRequestFailure();
        lastErr = err;
        const shouldRetry = attempt < attempts && this.isRetryableError(err);
        if (!shouldRetry) {
          throw err;
        }
        const backoff = Math.min(
          this.retryPolicy.maxDelayMs,
          this.retryPolicy.baseDelayMs * Math.max(1, 2 ** (attempt - 1))
        );
        await sleep(backoff);
      }
    }
    throw lastErr;
  }

  private async callSilent<T = unknown>(method: string, params?: unknown): Promise<T> {
    const request: JsonRpcRequest = {
      jsonrpc: "2.0",
      id: this.requestSeq++,
      method,
      params
    };
    const body = (await this.postJsonWithResilience(request, method)) as JsonRpcResponse<T>;
    if (body.error) {
      throw new Error(`RPC ${body.error.code}: ${body.error.message}`);
    }
    return body.result as T;
  }

  async call<T = unknown>(method: string, params?: unknown): Promise<T> {
    return this.callSilent(method, params);
  }

  async callWithProgress<T = unknown>(
    method: string,
    params?: unknown,
    onProgress?: ProgressHandler
  ): Promise<T> {
    const flowId = this.newFlowId("query");
    this.emitProgress(onProgress, {
      flowId,
      kind: "query",
      stage: "start",
      percent: 0,
      method
    });

    try {
      const request: JsonRpcRequest = {
        jsonrpc: "2.0",
        id: this.requestSeq++,
        method,
        params
      };

      this.emitProgress(onProgress, {
        flowId,
        kind: "query",
        stage: "request_sent",
        percent: 30,
        method,
      });

      const body = (await this.postJsonWithResilience(request, method)) as JsonRpcResponse<T>;
      this.emitProgress(onProgress, {
        flowId,
        kind: "query",
        stage: "response_received",
        percent: 80,
        method
      });

      if (body.error) {
        throw new Error(`RPC ${body.error.code}: ${body.error.message}`);
      }

      this.emitProgress(onProgress, {
        flowId,
        kind: "query",
        stage: "done",
        percent: 100,
        method
      });
      return body.result as T;
    } catch (err) {
      this.emitProgress(onProgress, {
        flowId,
        kind: "query",
        stage: "failed",
        percent: 100,
        method,
        message: this.toErrorMessage(err)
      });
      throw err;
    }
  }

  async batch<T = unknown>(
    requests: Array<{ method: string; params?: unknown }>
  ): Promise<Array<T>> {
    const methodHint = `batch(${requests.length})`;
    const payload: JsonRpcRequest[] = requests.map((r) => ({
      jsonrpc: "2.0",
      id: this.requestSeq++,
      method: r.method,
      params: r.params
    }));

    try {
      const body = (await this.postJsonWithResilience(
        payload,
        methodHint
      )) as Array<JsonRpcResponse<T>>;
      const index = new Map(body.map((x) => [x.id, x]));
      const out = payload.map((req) => {
        const item = index.get(req.id);
        if (!item) {
          throw new Error(`RPC batch missing response for id=${String(req.id)}`);
        }
        if (item.error) {
          throw new Error(`RPC ${item.error.code}: ${item.error.message}`);
        }
        return item.result as T;
      });
      return out;
    } catch (err) {
      throw err;
    }
  }

  async getSurfaceMap(): Promise<unknown> {
    return this.call("novovm_getSurfaceMap", {});
  }

  async getMethodDomain(method: string): Promise<MethodDomain> {
    const out = await this.call<{ domain?: string }>("novovm_getMethodDomain", {
      method
    });
    const domain = out?.domain ?? "unknown";
    if (domain === "novovm_mainnet" || domain === "evm_plugin") {
      return domain;
    }
    return "unknown";
  }

  // EVM plugin compatibility shortcuts
  async ethChainId(): Promise<string> {
    return this.call("eth_chainId", []);
  }

  async ethBlockNumber(): Promise<string> {
    return this.call("eth_blockNumber", []);
  }

  async ethGetBalance(address: string, blockTag: string = "latest"): Promise<string> {
    return this.call("eth_getBalance", [address, blockTag]);
  }

  async ethSendRawTransaction(rawTx: string): Promise<string> {
    return this.call("eth_sendRawTransaction", [rawTx]);
  }

  // WEB3003 DAO
  async web3003ListProposals(input?: {
    status?: string;
    limit?: number;
    cursor?: string;
  }): Promise<DaoProposalSummary[]> {
    return this.call("web3003_listProposals", [input ?? {}]);
  }

  async web3003GetProposal(proposalId: string): Promise<unknown> {
    return this.call("web3003_getProposal", [{ proposal_id: proposalId }]);
  }

  async web3003CastVote(input: {
    proposalId: string;
    voter: string;
    vote: "for" | "against" | "abstain" | string;
    weight?: string;
  }): Promise<DaoVoteReceipt> {
    return this.call("web3003_castVote", [
      {
        proposal_id: input.proposalId,
        voter: input.voter,
        vote: input.vote,
        weight: input.weight
      }
    ]);
  }

  async web3003GetVoteReceipt(proposalId: string, voter: string): Promise<DaoVoteReceipt> {
    return this.call("web3003_getVoteReceipt", [
      { proposal_id: proposalId, voter }
    ]);
  }

  // WEB3009 DEX (AMM atomic swap)
  async web3009GetPoolState(poolId: string): Promise<unknown> {
    return this.call("web3009_getPoolState", [{ pool_id: poolId }]);
  }

  async web3009QuoteSwap(input: {
    poolId: string;
    tokenIn: string;
    tokenOut: string;
    amountIn: string;
    slippageBps?: number;
  }): Promise<DexSwapQuote> {
    return this.call("web3009_quoteSwap", [
      {
        pool_id: input.poolId,
        token_in: input.tokenIn,
        token_out: input.tokenOut,
        amount_in: input.amountIn,
        slippage_bps: input.slippageBps
      }
    ]);
  }

  async web3009BuildAtomicSwap(input: {
    ucaId?: string;
    poolId: string;
    tokenIn: string;
    tokenOut: string;
    amountIn: string;
    minAmountOut: string;
    deadlineUnix: number;
  }): Promise<unknown> {
    return this.call("web3009_buildAtomicSwap", [
      {
        uca_id: input.ucaId,
        pool_id: input.poolId,
        token_in: input.tokenIn,
        token_out: input.tokenOut,
        amount_in: input.amountIn,
        min_amount_out: input.minAmountOut,
        deadline_unix: input.deadlineUnix
      }
    ]);
  }

  async web3009ExecuteAtomicSwap(input: {
    signedIntent: string;
    broadcast?: boolean;
  }): Promise<{ txHash?: string; intentId?: string; status?: string }> {
    return this.call("web3009_executeAtomicSwap", [
      { signed_intent: input.signedIntent, broadcast: input.broadcast ?? true }
    ]);
  }

  // Dual-track price display
  async getDualTrackPrice(symbolOrPair: string): Promise<DualTrackPrice> {
    return this.call("novovm_getDualTrackPrice", [{ symbol_or_pair: symbolOrPair }]);
  }

  async getDualTrackPrices(symbolOrPairs: string[]): Promise<DualTrackPrice[]> {
    return this.call("novovm_getDualTrackPrices", [{ symbols_or_pairs: symbolOrPairs }]);
  }

  // Multi-currency query/transfer (mainnet + plugin + external tool layer)
  async walletGetPortfolio(input: {
    ucaId?: string;
    walletAddress?: string;
    includeDomains?: Array<"novovm_mainnet" | "evm_plugin" | "external_chain">;
  }): Promise<AssetPortfolio> {
    return this.call("wallet_getPortfolio", [input]);
  }

  async walletGetAssetBalance(input: {
    domain: "novovm_mainnet" | "evm_plugin" | "external_chain";
    chain: string;
    standard: string;
    assetId: string;
    owner: string;
  }): Promise<{ amount: string; displayAmount?: string }> {
    return this.call("wallet_getAssetBalance", [input]);
  }

  async walletBuildAssetTransfer(input: AssetTransferInput): Promise<BuiltTransfer> {
    return this.call("wallet_buildAssetTransfer", [input]);
  }

  async walletSubmitAssetTransfer(input: {
    domain: "novovm_mainnet" | "evm_plugin" | "external_chain";
    chain: string;
    signedPayload: string;
  }): Promise<TransferSubmitResult> {
    return this.call("wallet_submitAssetTransfer", [input]);
  }

  async walletTransferWithSigner(input: {
    transfer: AssetTransferInput;
    signer: TransferIntentSigner;
    waitForFinal?: boolean;
    pollIntervalMs?: number;
    maxPolls?: number;
    onProgress?: ProgressHandler;
    onStatus?: TxStatusHandler;
  }): Promise<{
    built: BuiltTransfer;
    sign: TransferSignResult;
    submit: TransferSubmitResult;
    submitStatusSummary: TxStatusSummary;
    finalStatus?: { status: string; receipt?: unknown };
    finalStatusSummary?: TxStatusSummary;
  }> {
    const flowId = this.newFlowId("tx");
    const onProgress = input.onProgress;
    const onStatus = input.onStatus;

    this.emitProgress(onProgress, {
      flowId,
      kind: "tx",
      stage: "start",
      percent: 0,
      method: "wallet_transferWithSigner",
      data: { domain: input.transfer.domain, chain: input.transfer.chain }
    });

    this.emitProgress(onProgress, {
      flowId,
      kind: "tx",
      stage: "request_sent",
      percent: 12,
      method: "wallet_buildAssetTransfer"
    });
    const built = await this.walletBuildAssetTransfer(input.transfer);
    this.emitProgress(onProgress, {
      flowId,
      kind: "tx",
      stage: "response_received",
      percent: 28,
      method: "wallet_buildAssetTransfer",
      data: built
    });

    this.emitProgress(onProgress, {
      flowId,
      kind: "tx",
      stage: "request_sent",
      percent: 42,
      method: "signer.signTransfer",
      data: { signIntentId: built.signIntentId }
    });
    const sign = await input.signer.signTransfer({
      domain: built.domain,
      chain: built.chain,
      unsignedPayload: built.unsignedPayload,
      signIntentId: built.signIntentId,
      transfer: input.transfer
    });
    if (!sign?.signedPayload) {
      this.emitProgress(onProgress, {
        flowId,
        kind: "tx",
        stage: "failed",
        percent: 100,
        method: "signer.signTransfer",
        message: "signer did not return signedPayload"
      });
      throw new Error("signer did not return signedPayload");
    }
    this.emitProgress(onProgress, {
      flowId,
      kind: "tx",
      stage: "response_received",
      percent: 58,
      method: "signer.signTransfer",
      data: { signerMode: sign.signerMode, signature: sign.signature }
    });

    this.emitProgress(onProgress, {
      flowId,
      kind: "tx",
      stage: "request_sent",
      percent: 70,
      method: "wallet_submitAssetTransfer"
    });
    const submit = await this.walletSubmitAssetTransfer({
      domain: built.domain,
      chain: built.chain,
      signedPayload: sign.signedPayload
    });
    const submitStatusSummary = this.buildTxStatusSummary({
      status: submit.status,
      fallbackRawStatus: "submitted"
    });
    if (submit.txHash) {
      this.emitStatus(onStatus, {
        flowId,
        domain: built.domain,
        chain: built.chain,
        txHash: submit.txHash,
        rawStatus: submitStatusSummary.rawStatus,
        canonicalStatus: submitStatusSummary.canonicalStatus,
        statusLabel: submitStatusSummary.statusLabel,
        receipt: submitStatusSummary.receipt
      });
    }
    this.emitProgress(onProgress, {
      flowId,
      kind: "tx",
      stage: "submitted",
      percent: 78,
      method: "wallet_submitAssetTransfer",
      data: submit.txHash
        ? {
            ...submit,
            canonicalStatus: submitStatusSummary.canonicalStatus,
            statusLabel: submitStatusSummary.statusLabel
          }
        : submit
    });

    if (!input.waitForFinal || !submit.txHash) {
      this.emitProgress(onProgress, {
        flowId,
        kind: "tx",
        stage: "done",
        percent: 100,
        method: "wallet_transferWithSigner"
      });
      return { built, sign, submit, submitStatusSummary };
    }

    const pollIntervalMs = input.pollIntervalMs ?? 1500;
    const maxPolls = input.maxPolls ?? 40;
    for (let i = 0; i < maxPolls; i++) {
      await new Promise((resolve) => setTimeout(resolve, pollIntervalMs));
      const status = await this.walletGetAssetTxStatus({
        domain: built.domain,
        chain: built.chain,
        txHash: submit.txHash
      });
      const polledStatusSummary = this.buildTxStatusSummary(status);
      this.emitStatus(onStatus, {
        flowId,
        domain: built.domain,
        chain: built.chain,
        txHash: submit.txHash,
        rawStatus: polledStatusSummary.rawStatus,
        canonicalStatus: polledStatusSummary.canonicalStatus,
        statusLabel: polledStatusSummary.statusLabel,
        receipt: polledStatusSummary.receipt
      });
      this.emitProgress(onProgress, {
        flowId,
        kind: "tx",
        stage: "polling",
        percent: Math.min(95, 80 + i),
        method: "wallet_getAssetTxStatus",
        data: {
          ...status,
          canonicalStatus: polledStatusSummary.canonicalStatus,
          statusLabel: polledStatusSummary.statusLabel
        }
      });

      if (polledStatusSummary.canonicalStatus === "confirmed") {
        this.emitProgress(onProgress, {
          flowId,
          kind: "tx",
          stage: "confirmed",
          percent: 100,
          method: "wallet_getAssetTxStatus",
          data: {
            ...status,
            canonicalStatus: polledStatusSummary.canonicalStatus,
            statusLabel: polledStatusSummary.statusLabel
          }
        });
        return {
          built,
          sign,
          submit,
          submitStatusSummary,
          finalStatus: status,
          finalStatusSummary: polledStatusSummary
        };
      }

      if (polledStatusSummary.canonicalStatus === "failed") {
        this.emitProgress(onProgress, {
          flowId,
          kind: "tx",
          stage: "failed",
          percent: 100,
          method: "wallet_getAssetTxStatus",
          data: {
            ...status,
            canonicalStatus: polledStatusSummary.canonicalStatus,
            statusLabel: polledStatusSummary.statusLabel
          }
        });
        throw new Error(`transaction failed: ${status.status}`);
      }
    }

    this.emitProgress(onProgress, {
      flowId,
      kind: "tx",
      stage: "failed",
      percent: 100,
      method: "wallet_getAssetTxStatus",
      message: "transaction tracking timeout"
    });
    throw new Error("transaction tracking timeout");
  }

  async walletTransferWithKeyLiteSigner(input: {
    transfer: AssetTransferInput;
    liteSigner: KeyLiteModeSigner;
    signerMode?: KeyLiteMode;
    waitForFinal?: boolean;
    pollIntervalMs?: number;
    maxPolls?: number;
    onProgress?: ProgressHandler;
    onStatus?: TxStatusHandler;
  }): Promise<{
    built: BuiltTransfer;
    sign: TransferSignResult;
    submit: TransferSubmitResult;
    submitStatusSummary: TxStatusSummary;
    finalStatus?: { status: string; receipt?: unknown };
    finalStatusSummary?: TxStatusSummary;
  }> {
    const signer = createTransferSignerFromKeyLite({
      liteSigner: input.liteSigner,
      signerMode: input.signerMode
    });
    return this.walletTransferWithSigner({
      transfer: input.transfer,
      signer,
      waitForFinal: input.waitForFinal,
      pollIntervalMs: input.pollIntervalMs,
      maxPolls: input.maxPolls,
      onProgress: input.onProgress,
      onStatus: input.onStatus
    });
  }

  async walletTransferByUcaWithLocalSigner(input: {
    ucaId: string;
    domain: "novovm_mainnet" | "evm_plugin";
    chain: string;
    standard: string;
    assetId: string;
    to: string;
    amount: string;
    memo?: string;
    gasPolicy?: {
      maxFeePerGas?: string;
      maxPriorityFeePerGas?: string;
      gasLimit?: string;
    };
    keyId?: string;
    password: string;
    waitForFinal?: boolean;
    pollIntervalMs?: number;
    maxPolls?: number;
    onProgress?: ProgressHandler;
    onStatus?: TxStatusHandler;
  }): Promise<{
    built: BuiltTransfer;
    sign: TransferSignResult;
    submit: TransferSubmitResult;
    submitStatusSummary: TxStatusSummary;
    finalStatus?: { status: string; receipt?: unknown };
    finalStatusSummary?: TxStatusSummary;
  }> {
    if (!this.keyManager) {
      throw new Error("keyManager is required in local signer mode");
    }
    const from = this.resolveDefaultPersonaAddress({
      ucaId: input.ucaId,
      domain: input.domain,
      chain: input.chain
    });
    const transfer: AssetTransferInput = {
      domain: input.domain,
      chain: input.chain,
      standard: input.standard as AssetTransferInput["standard"],
      assetId: input.assetId,
      from,
      to: input.to,
      amount: input.amount,
      memo: input.memo,
      gasPolicy: input.gasPolicy
    };
    if (this.ucaTransferPolicyResolver) {
      const policy = await this.ucaTransferPolicyResolver(input.ucaId);
      const decision = evaluateUcaTransferPolicy({
        policy,
        transfer
      });
      if (!decision.ok) {
        throw new Error(`transfer blocked by policy: ${decision.code} ${decision.message ?? ""}`.trim());
      }
    }
    const signer = createTransferSignerFromKeyManager({
      keyManager: this.keyManager,
      ucaId: input.ucaId,
      keyId: input.keyId,
      passwordProvider: () => input.password,
      strictDomainMatch: true,
      strictChainMatch: true
    });
    return this.walletTransferWithSigner({
      transfer,
      signer,
      waitForFinal: input.waitForFinal,
      pollIntervalMs: input.pollIntervalMs,
      maxPolls: input.maxPolls,
      onProgress: input.onProgress,
      onStatus: input.onStatus
    });
  }

  async walletNovovmTransferByUca(input: {
    ucaId: string;
    chain?: string;
    standard: string;
    assetId: string;
    to: string;
    amount: string;
    memo?: string;
    keyId?: string;
    password: string;
    waitForFinal?: boolean;
    pollIntervalMs?: number;
    maxPolls?: number;
    onProgress?: ProgressHandler;
    onStatus?: TxStatusHandler;
  }): Promise<{
    built: BuiltTransfer;
    sign: TransferSignResult;
    submit: TransferSubmitResult;
    submitStatusSummary: TxStatusSummary;
    finalStatus?: { status: string; receipt?: unknown };
    finalStatusSummary?: TxStatusSummary;
  }> {
    return this.walletTransferByUcaWithLocalSigner({
      ...input,
      domain: "novovm_mainnet",
      chain: input.chain ?? "mainnet"
    });
  }

  async walletEvmTransferByUca(input: {
    ucaId: string;
    chain?: string;
    standard: string;
    assetId: string;
    to: string;
    amount: string;
    memo?: string;
    gasPolicy?: {
      maxFeePerGas?: string;
      maxPriorityFeePerGas?: string;
      gasLimit?: string;
    };
    keyId?: string;
    password: string;
    waitForFinal?: boolean;
    pollIntervalMs?: number;
    maxPolls?: number;
    onProgress?: ProgressHandler;
    onStatus?: TxStatusHandler;
  }): Promise<{
    built: BuiltTransfer;
    sign: TransferSignResult;
    submit: TransferSubmitResult;
    submitStatusSummary: TxStatusSummary;
    finalStatus?: { status: string; receipt?: unknown };
    finalStatusSummary?: TxStatusSummary;
  }> {
    return this.walletTransferByUcaWithLocalSigner({
      ...input,
      domain: "evm_plugin",
      chain: input.chain ?? "1"
    });
  }

  async walletSubmitAssetTransferWithProgress(input: {
    domain: "novovm_mainnet" | "evm_plugin" | "external_chain";
    chain: string;
    signedPayload: string;
    waitForFinal?: boolean;
    pollIntervalMs?: number;
    maxPolls?: number;
    onProgress?: ProgressHandler;
    onStatus?: TxStatusHandler;
  }): Promise<{
    submit: TransferSubmitResult;
    submitStatusSummary: TxStatusSummary;
    finalStatus?: { status: string; receipt?: unknown };
    finalStatusSummary?: TxStatusSummary;
  }> {
    const flowId = this.newFlowId("tx");
    const onProgress = input.onProgress;
    const onStatus = input.onStatus;

    this.emitProgress(onProgress, {
      flowId,
      kind: "tx",
      stage: "start",
      percent: 0,
      method: "wallet_submitAssetTransfer",
      data: { domain: input.domain, chain: input.chain }
    });

    const submit = await this.call<TransferSubmitResult>("wallet_submitAssetTransfer", [
      {
        domain: input.domain,
        chain: input.chain,
        signedPayload: input.signedPayload
      }
    ]);
    const submitStatusSummary = this.buildTxStatusSummary({
      status: submit.status,
      fallbackRawStatus: "submitted"
    });

    if (submit.txHash) {
      this.emitStatus(onStatus, {
        flowId,
        domain: input.domain,
        chain: input.chain,
        txHash: submit.txHash,
        rawStatus: submitStatusSummary.rawStatus,
        canonicalStatus: submitStatusSummary.canonicalStatus,
        statusLabel: submitStatusSummary.statusLabel,
        receipt: submitStatusSummary.receipt
      });
    }

    this.emitProgress(onProgress, {
      flowId,
      kind: "tx",
      stage: "submitted",
      percent: 35,
      method: "wallet_submitAssetTransfer",
      data: submit.txHash
        ? {
            ...submit,
            canonicalStatus: submitStatusSummary.canonicalStatus,
            statusLabel: submitStatusSummary.statusLabel
          }
        : submit
    });

    if (!input.waitForFinal || !submit.txHash) {
      this.emitProgress(onProgress, {
        flowId,
        kind: "tx",
        stage: "done",
        percent: 100,
        method: "wallet_submitAssetTransfer"
      });
      return { submit, submitStatusSummary };
    }

    const pollIntervalMs = input.pollIntervalMs ?? 1500;
    const maxPolls = input.maxPolls ?? 40;

    for (let i = 0; i < maxPolls; i++) {
      await new Promise((resolve) => setTimeout(resolve, pollIntervalMs));
      const status = await this.walletGetAssetTxStatus({
        domain: input.domain,
        chain: input.chain,
        txHash: submit.txHash
      });
      const polledStatusSummary = this.buildTxStatusSummary(status);
      this.emitStatus(onStatus, {
        flowId,
        domain: input.domain,
        chain: input.chain,
        txHash: submit.txHash,
        rawStatus: polledStatusSummary.rawStatus,
        canonicalStatus: polledStatusSummary.canonicalStatus,
        statusLabel: polledStatusSummary.statusLabel,
        receipt: polledStatusSummary.receipt
      });
      const percent = Math.min(95, 40 + i);
      this.emitProgress(onProgress, {
        flowId,
        kind: "tx",
        stage: "polling",
        percent,
        method: "wallet_getAssetTxStatus",
        data: {
          ...status,
          canonicalStatus: polledStatusSummary.canonicalStatus,
          statusLabel: polledStatusSummary.statusLabel
        }
      });

      if (polledStatusSummary.canonicalStatus === "confirmed") {
        this.emitProgress(onProgress, {
          flowId,
          kind: "tx",
          stage: "confirmed",
          percent: 100,
          method: "wallet_getAssetTxStatus",
          data: {
            ...status,
            canonicalStatus: polledStatusSummary.canonicalStatus,
            statusLabel: polledStatusSummary.statusLabel
          }
        });
        return {
          submit,
          submitStatusSummary,
          finalStatus: status,
          finalStatusSummary: polledStatusSummary
        };
      }

      if (polledStatusSummary.canonicalStatus === "failed") {
        this.emitProgress(onProgress, {
          flowId,
          kind: "tx",
          stage: "failed",
          percent: 100,
          method: "wallet_getAssetTxStatus",
          data: {
            ...status,
            canonicalStatus: polledStatusSummary.canonicalStatus,
            statusLabel: polledStatusSummary.statusLabel
          }
        });
        throw new Error(`transaction failed: ${status.status}`);
      }
    }

    this.emitProgress(onProgress, {
      flowId,
      kind: "tx",
      stage: "failed",
      percent: 100,
      method: "wallet_getAssetTxStatus",
      message: "transaction tracking timeout"
    });
    throw new Error("transaction tracking timeout");
  }

  async walletGetAssetTxStatus(input: {
    domain: "novovm_mainnet" | "evm_plugin" | "external_chain";
    chain: string;
    txHash: string;
  }): Promise<{ status: string; receipt?: unknown }> {
    return this.call("wallet_getAssetTxStatus", [input]);
  }

  // External chain tool (for non-hosted chains)
  async walletExtGetBalance(input: {
    connector: string;
    chain: string;
    assetId: string;
    owner: string;
    standard?: "native" | "erc20";
    tokenAddress?: string;
  }): Promise<{ amount: string; raw?: unknown }> {
    if (this.externalRouter) {
      return this.externalRouter.getBalance({
        connector: this.toExternalConnectorKind(input.connector),
        chain: input.chain,
        assetId: input.assetId,
        owner: input.owner,
        standard: input.standard,
        tokenAddress: input.tokenAddress
      });
    }
    return this.call("wallet_ext_getBalance", [input]);
  }

  async walletExtBuildUnsignedTransfer(input: {
    connector: string;
    chain: string;
    assetId: string;
    from: string;
    to: string;
    amount: string;
    standard?: "native" | "erc20";
    tokenAddress?: string;
  }): Promise<{ unsignedPayload: string; signIntentId?: string; payloadFormat?: string; raw?: unknown }> {
    if (this.externalRouter) {
      const out = await this.externalRouter.buildUnsignedTransfer({
        connector: this.toExternalConnectorKind(input.connector),
        chain: input.chain,
        assetId: input.assetId,
        from: input.from,
        to: input.to,
        amount: input.amount,
        standard: input.standard,
        tokenAddress: input.tokenAddress
      });
      return {
        unsignedPayload: out.unsignedPayload,
        signIntentId: out.signIntentId,
        payloadFormat: out.payloadFormat,
        raw: out.raw
      };
    }
    return this.call("wallet_ext_buildUnsignedTransfer", [input]);
  }

  async walletExtBroadcastSignedTx(input: {
    connector: string;
    chain: string;
    signedPayload: string;
  }): Promise<TransferSubmitResult> {
    if (this.externalRouter) {
      const out = await this.externalRouter.broadcastSignedTx({
        connector: this.toExternalConnectorKind(input.connector),
        chain: input.chain,
        signedPayload: input.signedPayload
      });
      return {
        txHash: out.txHash,
        status: out.status,
        domain: "external_chain",
        chain: out.chain
      };
    }
    return this.call("wallet_ext_broadcastSignedTx", [input]);
  }

  async walletExtGetTxStatus(input: {
    connector: string;
    chain: string;
    txHash: string;
  }): Promise<{ status: string; receipt?: unknown; txHash?: string; raw?: unknown }> {
    if (this.externalRouter) {
      const out = await this.externalRouter.getTxStatus({
        connector: this.toExternalConnectorKind(input.connector),
        chain: input.chain,
        txHash: input.txHash
      });
      return {
        status: out.status,
        receipt: out.receipt,
        txHash: out.txHash,
        raw: out.raw
      };
    }
    return this.call("wallet_ext_getTxStatus", [input]);
  }

  async walletExtTransferWithSigner(input: {
    connector: string;
    chain: string;
    assetId: string;
    from: string;
    to: string;
    amount: string;
    standard?: "native" | "erc20";
    tokenAddress?: string;
    signer: TransferIntentSigner;
    waitForFinal?: boolean;
    pollIntervalMs?: number;
    maxPolls?: number;
    onProgress?: ProgressHandler;
    onStatus?: TxStatusHandler;
  }): Promise<{
    built: { unsignedPayload: string; signIntentId?: string; payloadFormat?: string; raw?: unknown };
    sign: TransferSignResult;
    submit: TransferSubmitResult;
    finalStatus?: { status: string; receipt?: unknown; txHash?: string; raw?: unknown };
  }> {
    const flowId = this.newFlowId("ext-tx");
    const onProgress = input.onProgress;
    const onStatus = input.onStatus;

    this.emitProgress(onProgress, {
      flowId,
      kind: "tx",
      stage: "start",
      percent: 0,
      method: "wallet_ext_transferWithSigner",
      data: {
        connector: input.connector,
        chain: input.chain,
        assetId: input.assetId,
        standard: input.standard ?? "native"
      }
    });

    const built = await this.walletExtBuildUnsignedTransfer({
      connector: input.connector,
      chain: input.chain,
      assetId: input.assetId,
      from: input.from,
      to: input.to,
      amount: input.amount,
      standard: input.standard,
      tokenAddress: input.tokenAddress
    });
    this.emitProgress(onProgress, {
      flowId,
      kind: "tx",
      stage: "response_received",
      percent: 30,
      method: "wallet_ext_buildUnsignedTransfer",
      data: built
    });

    const sign = await input.signer.signTransfer({
      domain: "external_chain",
      chain: input.chain,
      unsignedPayload: built.unsignedPayload,
      signIntentId: built.signIntentId,
      transfer: {
        domain: "external_chain",
        chain: input.chain,
        standard: (input.standard ?? "native") as AssetTransferInput["standard"],
        assetId: input.assetId,
        from: input.from,
        to: input.to,
        amount: input.amount
      }
    });
    if (!sign?.signedPayload) {
      this.emitProgress(onProgress, {
        flowId,
        kind: "tx",
        stage: "failed",
        percent: 100,
        method: "signer.signTransfer",
        message: "signer did not return signedPayload"
      });
      throw new Error("signer did not return signedPayload");
    }

    const submit = await this.walletExtBroadcastSignedTx({
      connector: input.connector,
      chain: input.chain,
      signedPayload: sign.signedPayload
    });
    this.emitProgress(onProgress, {
      flowId,
      kind: "tx",
      stage: "submitted",
      percent: 65,
      method: "wallet_ext_broadcastSignedTx",
      data: submit
    });
    if (submit.txHash) {
      this.emitStatus(onStatus, {
        flowId,
        domain: "external_chain",
        chain: input.chain,
        txHash: submit.txHash,
        rawStatus: submit.status ?? "submitted",
        canonicalStatus: mapRawTxStatusToCanonical({
          status: submit.status ?? "submitted"
        }),
        statusLabel: canonicalTxStatusLabel(
          mapRawTxStatusToCanonical({ status: submit.status ?? "submitted" })
        )
      });
    }

    if (!input.waitForFinal || !submit.txHash) {
      this.emitProgress(onProgress, {
        flowId,
        kind: "tx",
        stage: "done",
        percent: 100,
        method: "wallet_ext_transferWithSigner"
      });
      return { built, sign, submit };
    }

    const pollIntervalMs = input.pollIntervalMs ?? 1500;
    const maxPolls = input.maxPolls ?? 40;
    for (let i = 0; i < maxPolls; i++) {
      await new Promise((resolve) => setTimeout(resolve, pollIntervalMs));
      const status = await this.walletExtGetTxStatus({
        connector: input.connector,
        chain: input.chain,
        txHash: submit.txHash
      });
      const canonical = mapRawTxStatusToCanonical({
        status: status.status,
        receipt: status.receipt
      });
      this.emitStatus(onStatus, {
        flowId,
        domain: "external_chain",
        chain: input.chain,
        txHash: submit.txHash,
        rawStatus: status.status,
        canonicalStatus: canonical,
        statusLabel: canonicalTxStatusLabel(canonical),
        receipt: status.receipt
      });
      this.emitProgress(onProgress, {
        flowId,
        kind: "tx",
        stage: "polling",
        percent: Math.min(95, 70 + i),
        method: "wallet_ext_getTxStatus",
        data: status
      });

      if (canonical === "confirmed") {
        this.emitProgress(onProgress, {
          flowId,
          kind: "tx",
          stage: "confirmed",
          percent: 100,
          method: "wallet_ext_getTxStatus",
          data: status
        });
        return { built, sign, submit, finalStatus: status };
      }
      if (canonical === "failed") {
        this.emitProgress(onProgress, {
          flowId,
          kind: "tx",
          stage: "failed",
          percent: 100,
          method: "wallet_ext_getTxStatus",
          data: status
        });
        throw new Error(`external transaction failed: ${status.status}`);
      }
    }

    this.emitProgress(onProgress, {
      flowId,
      kind: "tx",
      stage: "failed",
      percent: 100,
      method: "wallet_ext_getTxStatus",
      message: "external transaction tracking timeout"
    });
    throw new Error("external transaction tracking timeout");
  }

  // Core SDK auto-upgrade control plane
  async sdkGetUpgradePolicy(): Promise<CoreUpgradePolicy> {
    return this.call("sdk_getUpgradePolicy", []);
  }

  async sdkSetUpgradePolicy(policy: CoreUpgradePolicy): Promise<{ updated: boolean }> {
    return this.call("sdk_setUpgradePolicy", [policy]);
  }

  async sdkGetCurrentVersions(): Promise<Record<string, string>> {
    return this.call("sdk_getCurrentVersions", []);
  }

  async sdkCheckForUpdate(channel?: "stable" | "beta" | "canary"): Promise<CoreUpdateCheckResult> {
    return this.call("sdk_checkForUpdate", [{ channel }]);
  }

  async sdkApplyUpdate(input: {
    channel?: "stable" | "beta" | "canary";
    packageNames?: string[];
    offlineBundlePath?: string;
  }): Promise<{ applied: boolean; rollbackAvailable: boolean }> {
    return this.call("sdk_applyUpdate", [input]);
  }

  async sdkPrepareOfflineUpdatePlan(
    input: PrepareOfflineUpdatePlanInput
  ): Promise<PreparedOfflineUpdatePlan> {
    return prepareOfflineUpdatePlan(input);
  }

  async sdkExecuteOfflineUpdatePlan(
    plan: PreparedOfflineUpdatePlan,
    hooks: UpdateActivationHooks
  ): Promise<OfflineUpdateExecutionResult> {
    return executeOfflineUpdatePlan(plan, hooks);
  }

  // UCA + Persona account graph
  async walletCreateUca(input?: UcaCreateInput): Promise<UcaProfile> {
    if (this.accountManager) {
      return this.accountManager.createUca(input);
    }
    return this.call("wallet_createUca", [input ?? {}]);
  }

  async walletGetUca(input: { ucaId: string }): Promise<UcaProfile> {
    if (this.accountManager) {
      const out = this.accountManager.getUca(input.ucaId);
      if (!out) {
        throw new Error(`uca not found: ${input.ucaId}`);
      }
      return out;
    }
    return this.call("wallet_getUca", [input]);
  }

  async walletListUcas(input?: { cursor?: string; limit?: number }): Promise<UcaProfile[]> {
    if (this.accountManager) {
      return this.paginateByOffset(this.accountManager.listUcas(), input);
    }
    return this.call("wallet_listUcas", [input ?? {}]);
  }

  async walletUpdateUca(input: UcaUpdateInput): Promise<UcaProfile> {
    if (this.accountManager) {
      return this.accountManager.updateUca(input);
    }
    return this.call("wallet_updateUca", [input]);
  }

  async walletDeleteUca(input: { ucaId: string }): Promise<{ removed: boolean; removedPersonaCount?: number }> {
    if (this.accountManager) {
      return this.accountManager.deleteUca(input.ucaId);
    }
    return this.call("wallet_deleteUca", [input]);
  }

  async walletBindPersona(input: PersonaBindInput): Promise<PersonaBinding> {
    if (this.accountManager) {
      return this.accountManager.bindPersona(input);
    }
    return this.call("wallet_bindPersona", [input]);
  }

  async walletUnbindPersona(input: PersonaRef): Promise<{ removed: boolean }> {
    if (this.accountManager) {
      return this.accountManager.unbindPersona(input);
    }
    return this.call("wallet_unbindPersona", [input]);
  }

  async walletSetDefaultPersona(input: PersonaRef): Promise<PersonaBinding> {
    if (this.accountManager) {
      return this.accountManager.setDefaultPersonaByRef(input);
    }
    return this.call("wallet_setDefaultPersona", [input]);
  }

  async walletGetPersona(input: PersonaRef): Promise<PersonaBinding | null> {
    if (this.accountManager) {
      return this.accountManager.getPersona(input) ?? null;
    }
    return this.call("wallet_getPersona", [input]);
  }

  async walletListPersonas(input?: {
    ucaId?: string;
    domain?: "novovm_mainnet" | "evm_plugin" | "external_chain";
    chainNamespace?: string;
    chainId?: string;
  }): Promise<PersonaBinding[]> {
    if (this.accountManager) {
      return this.accountManager.listPersonas(input);
    }
    return this.call("wallet_listPersonas", [input ?? {}]);
  }

  async walletResolveUcaByPersona(input: PersonaRef): Promise<UcaProfile | null> {
    if (this.accountManager) {
      return this.accountManager.resolveUcaByPersona(input) ?? null;
    }
    return this.call("wallet_resolveUcaByPersona", [input]);
  }

  // Key manager (auto + manual + encrypted store)
  async walletGenerateKey(
    input: KeyGenerateInput & {
      password?: string;
      policyOverride?: LocalDataProtectionPolicy;
    }
  ): Promise<ManagedKeyMeta> {
    if (this.keyManager) {
      return this.keyManager.generateKey({
        ...input,
        password: this.requireLocalSecret("password", input.password)
      });
    }
    const { password: _password, policyOverride: _policyOverride, ...remoteInput } = input;
    return this.call("wallet_generateKey", [remoteInput]);
  }

  async walletImportKey(
    input: KeyImportInput & {
      password?: string;
      policyOverride?: LocalDataProtectionPolicy;
    }
  ): Promise<ManagedKeyMeta> {
    if (this.keyManager) {
      return this.keyManager.importKey({
        ...input,
        password: this.requireLocalSecret("password", input.password)
      });
    }
    const { password: _password, policyOverride: _policyOverride, ...remoteInput } = input;
    return this.call("wallet_importKey", [remoteInput]);
  }

  async walletListKeys(input?: KeyQuery): Promise<ManagedKeyMeta[]> {
    if (this.keyManager) {
      return this.keyManager.listKeys(input);
    }
    return this.call("wallet_listKeys", [input ?? {}]);
  }

  async walletGetKeyMeta(input: { keyId: string }): Promise<ManagedKeyMeta | null> {
    if (this.keyManager) {
      return this.keyManager.getKeyMeta(input.keyId) ?? null;
    }
    return this.call("wallet_getKeyMeta", [input]);
  }

  async walletSetDefaultKey(input: { keyId: string }): Promise<ManagedKeyMeta> {
    if (this.keyManager) {
      return this.keyManager.setDefaultKey(input.keyId);
    }
    return this.call("wallet_setDefaultKey", [input]);
  }

  async walletDeleteKey(input: { keyId: string }): Promise<{ removed: boolean }> {
    if (this.keyManager) {
      return this.keyManager.deleteKey(input.keyId);
    }
    return this.call("wallet_deleteKey", [input]);
  }

  async walletRotateKey(input: {
    keyId: string;
    password?: string;
    keepOld?: boolean;
    newLabel?: string;
    setDefault?: boolean;
    policyOverride?: LocalDataProtectionPolicy;
  }): Promise<{ oldKeyId: string; newKey: ManagedKeyMeta }> {
    if (this.keyManager) {
      return this.keyManager.rotateKey({
        ...input,
        password: this.requireLocalSecret("password", input.password)
      });
    }
    const { password: _password, policyOverride: _policyOverride, ...remoteInput } = input;
    return this.call("wallet_rotateKey", [remoteInput]);
  }

  async walletExportKeyBackup(input: {
    keyId: string;
    password?: string;
    exportPassword?: string;
  }): Promise<KeyBackupPackage> {
    if (this.keyManager) {
      return this.keyManager.exportEncryptedBackup({
        keyId: input.keyId,
        password: this.requireLocalSecret("password", input.password),
        exportPassword: this.requireLocalSecret("exportPassword", input.exportPassword)
      });
    }
    const { password: _password, exportPassword: _exportPassword, ...remoteInput } = input;
    return this.call("wallet_exportKeyBackup", [remoteInput]);
  }

  async walletImportKeyBackup(input: {
    backup: KeyBackupPackage;
    exportPassword?: string;
    storePassword?: string;
    setDefault?: boolean;
    labelOverride?: string;
    policyOverride?: LocalDataProtectionPolicy;
  }): Promise<ManagedKeyMeta> {
    if (this.keyManager) {
      return this.keyManager.importEncryptedBackup({
        backup: input.backup,
        exportPassword: this.requireLocalSecret("exportPassword", input.exportPassword),
        storePassword: this.requireLocalSecret("storePassword", input.storePassword),
        setDefault: input.setDefault,
        labelOverride: input.labelOverride,
        policyOverride: input.policyOverride
      });
    }
    const {
      exportPassword: _exportPassword,
      storePassword: _storePassword,
      policyOverride: _policyOverride,
      ...remoteInput
    } = input;
    return this.call("wallet_importKeyBackup", [remoteInput]);
  }

  // Unified user identity (optional KYC, not mandatory)
  async userRegister(input: UserRegisterInput): Promise<{ userId: string; ucaId?: string }> {
    if (this.localSecurityManager) {
      const profile = await this.localSecurityManager.registerUser(input);
      return { userId: profile.userId, ucaId: profile.ucaId };
    }
    return this.call("wallet_userRegister", [input]);
  }

  async userGetProfile(input: { userId?: string; ucaId?: string }): Promise<UserProfile> {
    if (this.localSecurityManager) {
      const profile = input.userId
        ? this.localSecurityManager.getUserProfile(input.userId)
        : input.ucaId
          ? this.localSecurityManager.findUserProfileByUca(input.ucaId)
          : undefined;
      if (!profile) {
        throw new Error("user not found");
      }
      return profile;
    }
    return this.call("wallet_userGetProfile", [input]);
  }

  async userUpdateProfile(input: UserUpdateProfileInput): Promise<UserProfile> {
    if (this.localSecurityManager) {
      return this.localSecurityManager.updateUserProfile(input);
    }
    return this.call("wallet_userUpdateProfile", [input]);
  }

  async userSetKycPreference(input: {
    userId: string;
    kycMode: "none" | "basic" | "enhanced";
    consent?: boolean;
  }): Promise<{ updated: boolean; kycMode: string }> {
    if (this.localSecurityManager) {
      const out = await this.localSecurityManager.setKycPreference(input);
      return { updated: out.updated, kycMode: out.profile.kycMode };
    }
    return this.call("wallet_userSetKycPreference", [input]);
  }

  async userChangePassword(input: UserChangePasswordInput): Promise<{ updated: boolean }> {
    if (this.localSecurityManager) {
      return this.localSecurityManager.changePassword(input);
    }
    return this.call("wallet_userChangePassword", [input]);
  }

  // Local data privacy protection (AEAD / privacy commitment / ZK optional)
  async sdkGetLocalDataProtectionPolicy(input?: {
    userId?: string;
  }): Promise<LocalDataProtectionPolicy> {
    if (this.localSecurityManager) {
      const userId = input?.userId;
      if (!userId) {
        throw new Error("userId is required in local mode");
      }
      return this.localSecurityManager.getLocalDataProtectionPolicy(userId);
    }
    return this.call("sdk_getLocalDataProtectionPolicy", [input ?? {}]);
  }

  async sdkSetLocalDataProtectionPolicy(input: {
    userId?: string;
    policy: LocalDataProtectionPolicy;
  }): Promise<{ updated: boolean }> {
    if (this.localSecurityManager) {
      const userId = input.userId;
      if (!userId) {
        throw new Error("userId is required in local mode");
      }
      return this.localSecurityManager.setLocalDataProtectionPolicy(userId, input.policy);
    }
    return this.call("sdk_setLocalDataProtectionPolicy", [input]);
  }

  async sdkProtectLocalData(input: {
    userId?: string;
    password?: string;
    dataId: string;
    plainText: string;
    policyOverride?: LocalDataProtectionPolicy;
  }): Promise<LocalDataProtectResult> {
    if (this.localSecurityManager) {
      if (!input.userId) {
        throw new Error("userId is required in local mode");
      }
      if (!input.password) {
        throw new Error("password is required in local mode");
      }
      return this.localSecurityManager.protectLocalData({
        userId: input.userId,
        password: input.password,
        dataId: input.dataId,
        plainText: input.plainText,
        policyOverride: input.policyOverride
      });
    }
    return this.call("sdk_protectLocalData", [input]);
  }

  async sdkRecoverLocalData(input: {
    userId?: string;
    password?: string;
    dataId: string;
    cipherText: string;
    nonce: string;
    tag?: string;
  }): Promise<LocalDataRecoverResult> {
    if (this.localSecurityManager) {
      if (!input.userId) {
        throw new Error("userId is required in local mode");
      }
      if (!input.password) {
        throw new Error("password is required in local mode");
      }
      return this.localSecurityManager.recoverLocalData({
        userId: input.userId,
        password: input.password,
        dataId: input.dataId
      });
    }
    return this.call("sdk_recoverLocalData", [input]);
  }

  async sdkGetLocalDataSeal(input: { userId?: string; dataId: string }): Promise<LocalDataSeal> {
    if (this.localSecurityManager) {
      if (!input.userId) {
        throw new Error("userId is required in local mode");
      }
      return this.localSecurityManager.getLocalDataSeal({
        userId: input.userId,
        dataId: input.dataId
      });
    }
    return this.call("sdk_getLocalDataSeal", [input]);
  }

  async sdkGenerateLocalDataZkProof(input: {
    userId?: string;
    dataId: string;
    challenge: string;
    proofType?: "bulletproof" | "groth16" | "ringct";
  }): Promise<ZkProofBundle> {
    if (this.localSecurityManager) {
      if (!input.userId) {
        throw new Error("userId is required in local mode");
      }
      return this.localSecurityManager.generateLocalDataZkProof({
        userId: input.userId,
        dataId: input.dataId,
        challenge: input.challenge,
        proofType: input.proofType
      });
    }
    return this.call("sdk_generateLocalDataZkProof", [input]);
  }

  async sdkVerifyLocalDataZkProof(input: {
    userId?: string;
    dataId: string;
    challenge: string;
    proofBundle: ZkProofBundle;
  }): Promise<{ valid: boolean }> {
    if (this.localSecurityManager) {
      if (!input.userId) {
        throw new Error("userId is required in local mode");
      }
      return this.localSecurityManager.verifyLocalDataZkProof({
        userId: input.userId,
        dataId: input.dataId,
        challenge: input.challenge,
        proofBundle: input.proofBundle
      });
    }
    return this.call("sdk_verifyLocalDataZkProof", [input]);
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
