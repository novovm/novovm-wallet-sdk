import {
  AssetTransferInput,
  BuiltTransfer,
  KeyManager,
  TransferSubmitResult,
  WalletSdkClient,
  createTransferSignerFromKeyManager,
  mapProgressEventToUiState
} from "../../packages/sdk-ts/src";

class DualDomainDemoClient extends WalletSdkClient {
  private txStatusRound = 0;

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
    this.txStatusRound = 0;
    return {
      txHash: `0xdemo_${input.domain}_${Date.now().toString(16)}`,
      status: "submitted",
      domain: input.domain,
      chain: input.chain
    };
  }

  async walletGetAssetTxStatus(_input: {
    domain: "novovm_mainnet" | "evm_plugin" | "external_chain";
    chain: string;
    txHash: string;
  }): Promise<{ status: string; receipt?: unknown }> {
    this.txStatusRound += 1;
    if (this.txStatusRound < 2) {
      return { status: "pending" };
    }
    return {
      status: "confirmed",
      receipt: {
        blockNumber: "0x123456",
        status: "0x1"
      }
    };
  }
}

async function main() {
  const client = new DualDomainDemoClient();
  const keyManager = new KeyManager();

  await keyManager.generateKey({
    ucaId: "uca_demo_dual_progress",
    domain: "evm_plugin",
    chainId: "eip155:1",
    algorithm: "secp256k1",
    label: "progress_evm_key",
    setDefault: true,
    password: "Password_123"
  });
  await keyManager.generateKey({
    ucaId: "uca_demo_dual_progress",
    domain: "novovm_mainnet",
    chainId: "novovm:mainnet",
    algorithm: "ed25519",
    label: "progress_novovm_key",
    setDefault: true,
    password: "Password_123"
  });

  const signer = createTransferSignerFromKeyManager({
    keyManager,
    passwordProvider: () => "Password_123",
    preferAoem: false
  });

  const evmTransfer: AssetTransferInput = {
    domain: "evm_plugin",
    chain: "eip155:1",
    standard: "erc20",
    assetId: "USDT",
    from: "0x1111111111111111111111111111111111111111",
    to: "0x2222222222222222222222222222222222222222",
    amount: "1000000"
  };
  const novovmTransfer: AssetTransferInput = {
    domain: "novovm_mainnet",
    chain: "novovm:mainnet",
    standard: "web30",
    assetId: "SVM",
    from: "novovm1demoaccount0001",
    to: "novovm1demoreceiver0001",
    amount: "5000000000"
  };

  const evmSummary = await runTransfer(client, signer, evmTransfer, "EVM");
  const novovmSummary = await runTransfer(client, signer, novovmTransfer, "NOVOVM");

  console.log("dual_domain_progress_summary:");
  console.log(
    JSON.stringify(
      {
        evm: evmSummary,
        novovm: novovmSummary
      },
      null,
      2
    )
  );
}

async function runTransfer(
  client: WalletSdkClient,
  signer: ReturnType<typeof createTransferSignerFromKeyManager>,
  transfer: AssetTransferInput,
  tag: string
): Promise<{ txHash?: string; finalStatus?: string; phases: string[] }> {
  const phases: string[] = [];
  const result = await client.walletTransferWithSigner({
    transfer,
    signer,
    waitForFinal: true,
    pollIntervalMs: 20,
    maxPolls: 10,
    onProgress: (event) => {
      const ui = mapProgressEventToUiState(event);
      const line = `[${tag}] ${event.stage}@${event.percent}% -> ${ui.phase}`;
      phases.push(ui.phase);
      console.log(line);
    }
  });
  return {
    txHash: result.submit.txHash,
    finalStatus: result.finalStatus?.status,
    phases: dedupeKeepOrder(phases)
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
