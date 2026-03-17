import {
  AssetTransferInput,
  BuiltTransfer,
  KeyManager,
  TransferSubmitResult,
  WalletSdkClient,
  createTransferSignerFromKeyManager
} from "../../packages/sdk-ts/src";

class DemoWalletSdkClient extends WalletSdkClient {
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
      signIntentId: `intent_${Date.now()}`
    };
  }

  async walletSubmitAssetTransfer(input: {
    domain: "novovm_mainnet" | "evm_plugin" | "external_chain";
    chain: string;
    signedPayload: string;
  }): Promise<TransferSubmitResult> {
    this.txStatusRound = 0;
    return {
      txHash: `0xdemo_${Date.now().toString(16)}`,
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
    if (this.txStatusRound < 3) {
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
  const client = new DemoWalletSdkClient();
  const keyManager = new KeyManager();
  await keyManager.generateKey({
    ucaId: "uca_demo_progress_001",
    domain: "evm_plugin",
    chainId: "eip155:1",
    algorithm: "secp256k1",
    label: "progress_demo_key",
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

  const progressLog: string[] = [];
  const result = await client.walletTransferWithSigner({
    transfer,
    signer,
    waitForFinal: true,
    pollIntervalMs: 20,
    maxPolls: 10,
    onProgress: (event) => {
      const line = `${event.stage}@${event.percent}%:${event.method ?? "unknown"}`;
      progressLog.push(line);
      console.log(line);
    }
  });

  console.log("transfer_result:");
  console.log(
    JSON.stringify(
      {
        txHash: result.submit.txHash,
        finalStatus: result.finalStatus?.status,
        progressCount: progressLog.length
      },
      null,
      2
    )
  );
}

main().catch((err) => {
  console.error(err);
});
