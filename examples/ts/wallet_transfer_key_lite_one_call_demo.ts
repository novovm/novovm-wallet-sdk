import {
  AssetTransferInput,
  BuiltTransfer,
  TransferSubmitResult,
  WalletSdkClient
} from "../../packages/sdk-ts/src";
import { createLocalSigner } from "../../packages/key-sdk-lite-ts/src";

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
      txHash: `0xlite_${Date.now().toString(16)}`,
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
    return { status: "confirmed", receipt: { status: "0x1" } };
  }
}

async function main() {
  const client = new DemoWalletSdkClient();

  const liteSigner = createLocalSigner(async (intent) => {
    return {
      version: "1",
      intentId: intent.intentId,
      algorithm: "secp256k1",
      signature: `sig_${intent.intentId.slice(0, 12)}`,
      pubkeyHint: "pkh_demo",
      deviceId: "device_demo_001",
      signedAtMs: Date.now()
    };
  });

  const transfer: AssetTransferInput = {
    domain: "evm_plugin",
    chain: "1",
    standard: "erc20",
    assetId: "USDT",
    from: "0x1111111111111111111111111111111111111111",
    to: "0x3333333333333333333333333333333333333333",
    amount: "5000000"
  };

  const out = await client.walletTransferWithKeyLiteSigner({
    transfer,
    liteSigner,
    signerMode: "local",
    waitForFinal: true,
    pollIntervalMs: 20,
    maxPolls: 10
  });

  console.log(
    JSON.stringify(
      {
        txHash: out.submit.txHash,
        signerMode: out.sign.signerMode,
        finalStatus: out.finalStatus?.status,
        finalCanonical: out.finalStatusSummary?.canonicalStatus
      },
      null,
      2
    )
  );
}

main().catch((err) => {
  console.error(err);
});
