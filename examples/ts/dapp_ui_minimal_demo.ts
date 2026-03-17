import {
  AssetTransferInput,
  BuiltTransfer,
  KeyManager,
  TransferSubmitResult,
  WalletSdkClient,
  canonicalTxStatusLabel,
  createTransferSignerFromKeyManager,
  mapProgressEventToUiState,
  mapRawTxStatusToCanonical
} from "../../packages/sdk-ts/src";

class MinimalDappUiModel {
  private phase = "unknown";
  private label = "";
  private percent = 0;
  private history: string[] = [];

  onProgressEvent(event: {
    stage: string;
    percent: number;
    method?: string;
    data?: unknown;
  }): void {
    const mapped = mapProgressEventToUiState({
      flowId: "demo_flow",
      kind: "tx",
      stage: event.stage as
        | "start"
        | "request_sent"
        | "response_received"
        | "submitted"
        | "polling"
        | "confirmed"
        | "done"
        | "failed",
      percent: event.percent,
      method: event.method,
      data: event.data,
      timestampMs: Date.now()
    });
    this.phase = mapped.phase;
    this.label = mapped.label;
    this.percent = mapped.percent;
    this.history.push(`${mapped.phase}@${mapped.percent}%`);
  }

  snapshot(): { phase: string; label: string; percent: number; history: string[] } {
    return {
      phase: this.phase,
      label: this.label,
      percent: this.percent,
      history: dedupeKeepOrder(this.history)
    };
  }
}

class DappDemoClient extends WalletSdkClient {
  private rounds = new Map<string, number>();
  private txDomain = new Map<string, string>();

  constructor() {
    super({ endpoint: "http://127.0.0.1:0" });
  }

  async walletBuildAssetTransfer(input: AssetTransferInput): Promise<BuiltTransfer> {
    return {
      domain: input.domain,
      chain: input.chain,
      unsignedPayload: JSON.stringify({
        kind: "transfer_v1",
        standard: input.standard,
        assetId: input.assetId,
        from: input.from,
        to: input.to,
        amount: input.amount
      }),
      signIntentId: `intent_${input.domain}_${Date.now()}`
    };
  }

  async walletSubmitAssetTransfer(input: {
    domain: "novovm_mainnet" | "evm_plugin" | "external_chain";
    chain: string;
    signedPayload: string;
  }): Promise<TransferSubmitResult> {
    const txHash = `0xdapp_demo_${input.domain}_${Date.now().toString(16)}`;
    this.rounds.set(txHash, 0);
    this.txDomain.set(txHash, input.domain);
    return {
      txHash,
      status: "submitted",
      domain: input.domain,
      chain: input.chain
    };
  }

  async walletGetAssetTxStatus(input: {
    domain: "novovm_mainnet" | "evm_plugin" | "external_chain";
    chain: string;
    txHash: string;
  }): Promise<{ status: string; receipt?: unknown }> {
    const old = this.rounds.get(input.txHash) ?? 0;
    const round = old + 1;
    this.rounds.set(input.txHash, round);
    const domain = this.txDomain.get(input.txHash) ?? input.domain;

    if (domain === "evm_plugin") {
      if (round === 1) {
        return { status: "broadcasted" };
      }
      if (round === 2) {
        return { status: "pending" };
      }
      return { status: "finalized", receipt: { status: "0x1", blockNumber: "0x1234" } };
    }

    if (round === 1) {
      return { status: "submitted" };
    }
    if (round === 2) {
      return { status: "onchain" };
    }
    return { status: "confirmed", receipt: { status: "success", blockNumber: "0x5678" } };
  }
}

async function main() {
  const client = new DappDemoClient();
  const keyManager = new KeyManager();
  await keyManager.generateKey({
    ucaId: "uca_demo_dapp_ui",
    domain: "evm_plugin",
    chainId: "eip155:1",
    algorithm: "secp256k1",
    setDefault: true,
    password: "Password_123"
  });
  await keyManager.generateKey({
    ucaId: "uca_demo_dapp_ui",
    domain: "novovm_mainnet",
    chainId: "novovm:mainnet",
    algorithm: "ed25519",
    setDefault: true,
    password: "Password_123"
  });

  const signer = createTransferSignerFromKeyManager({
    keyManager,
    passwordProvider: () => "Password_123",
    preferAoem: false
  });

  const evmUi = new MinimalDappUiModel();
  const novovmUi = new MinimalDappUiModel();

  const evm = await runOneTransfer(client, signer, evmUi, {
    domain: "evm_plugin",
    chain: "eip155:1",
    standard: "erc20",
    assetId: "USDT",
    from: "0x1111111111111111111111111111111111111111",
    to: "0x2222222222222222222222222222222222222222",
    amount: "1000000"
  });
  const novovm = await runOneTransfer(client, signer, novovmUi, {
    domain: "novovm_mainnet",
    chain: "novovm:mainnet",
    standard: "web30",
    assetId: "SVM",
    from: "novovm1sender",
    to: "novovm1receiver",
    amount: "5000000000"
  });

  console.log("dapp_ui_summary:");
  console.log(
    JSON.stringify(
      {
        evm: {
          txHash: evm.txHash,
          finalRawStatus: evm.finalRawStatus,
          canonical: evm.canonical,
          canonicalLabel: canonicalTxStatusLabel(evm.canonical),
          ui: evmUi.snapshot()
        },
        novovm: {
          txHash: novovm.txHash,
          finalRawStatus: novovm.finalRawStatus,
          canonical: novovm.canonical,
          canonicalLabel: canonicalTxStatusLabel(novovm.canonical),
          ui: novovmUi.snapshot()
        }
      },
      null,
      2
    )
  );
}

async function runOneTransfer(
  client: WalletSdkClient,
  signer: ReturnType<typeof createTransferSignerFromKeyManager>,
  ui: MinimalDappUiModel,
  transfer: AssetTransferInput
): Promise<{ txHash: string; finalRawStatus: string; canonical: ReturnType<typeof mapRawTxStatusToCanonical> }> {
  const out = await client.walletTransferWithSigner({
    transfer,
    signer,
    waitForFinal: true,
    pollIntervalMs: 20,
    maxPolls: 10,
    onProgress: (event) => ui.onProgressEvent(event)
  });
  const finalRawStatus = out.finalStatus?.status ?? "unknown";
  const canonical = mapRawTxStatusToCanonical({
    status: finalRawStatus,
    receipt: out.finalStatus?.receipt
  });
  return {
    txHash: out.submit.txHash ?? "",
    finalRawStatus,
    canonical
  };
}

function dedupeKeepOrder(values: string[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const v of values) {
    if (seen.has(v)) {
      continue;
    }
    seen.add(v);
    out.push(v);
  }
  return out;
}

main().catch((err) => {
  console.error(err);
});
