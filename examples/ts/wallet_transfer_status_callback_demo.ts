import {
  AssetTransferInput,
  BuiltTransfer,
  KeyManager,
  TransferSubmitResult,
  WalletSdkClient,
  createTransferSignerFromKeyManager
} from "../../packages/sdk-ts/src";

class StatusCallbackDemoClient extends WalletSdkClient {
  private rounds = new Map<string, number>();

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
      signIntentId: `intent_${Date.now()}`
    };
  }

  async walletSubmitAssetTransfer(input: {
    domain: "novovm_mainnet" | "evm_plugin" | "external_chain";
    chain: string;
    signedPayload: string;
  }): Promise<TransferSubmitResult> {
    const txHash = `0xstatus_demo_${Date.now().toString(16)}`;
    this.rounds.set(txHash, 0);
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
    if (round === 1) {
      return { status: "broadcasted" };
    }
    if (round === 2) {
      return { status: "pending" };
    }
    return { status: "finalized", receipt: { status: "0x1", blockNumber: "0x9999" } };
  }
}

async function main() {
  const client = new StatusCallbackDemoClient();
  const keyManager = new KeyManager();
  await keyManager.generateKey({
    ucaId: "uca_status_callback_demo",
    domain: "evm_plugin",
    chainId: "eip155:1",
    algorithm: "secp256k1",
    setDefault: true,
    password: "Password_123"
  });
  const signer = createTransferSignerFromKeyManager({
    keyManager,
    passwordProvider: () => "Password_123",
    preferAoem: false
  });

  const transfer: AssetTransferInput = {
    domain: "evm_plugin",
    chain: "eip155:1",
    standard: "erc20",
    assetId: "USDT",
    from: "0x1111111111111111111111111111111111111111",
    to: "0x2222222222222222222222222222222222222222",
    amount: "1000000"
  };

  const statusHistory: string[] = [];
  const out = await client.walletTransferWithSigner({
    transfer,
    signer,
    waitForFinal: true,
    pollIntervalMs: 20,
    maxPolls: 10,
    onStatus: (status) => {
      const line = `${status.rawStatus} -> ${status.canonicalStatus} (${status.statusLabel})`;
      statusHistory.push(line);
      console.log(line);
    }
  });

  console.log("status_callback_summary:");
  console.log(
    JSON.stringify(
      {
        txHash: out.submit.txHash,
        submitStatusSummary: out.submitStatusSummary,
        finalStatus: out.finalStatus?.status,
        finalStatusSummary: out.finalStatusSummary,
        statusHistory
      },
      null,
      2
    )
  );
}

main().catch((err) => {
  console.error(err);
});
