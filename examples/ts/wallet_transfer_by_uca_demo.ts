import {
  AccountManager,
  AssetTransferInput,
  BuiltTransfer,
  KeyManager,
  TransferSubmitResult,
  WalletSdkClient
} from "../../packages/sdk-ts/src";

class DemoWalletSdkClient extends WalletSdkClient {
  private txStatusRound = 0;

  constructor(accountManager: AccountManager, keyManager: KeyManager) {
    super({
      endpoint: "http://127.0.0.1:0",
      accountManager,
      keyManager
    });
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
    if (this.txStatusRound < 2) {
      return { status: "pending" };
    }
    return {
      status: "confirmed",
      receipt: {
        blockNumber: "0x223344",
        status: "0x1"
      }
    };
  }
}

async function main() {
  const accountManager = new AccountManager();
  const keyManager = new KeyManager();
  const client = new DemoWalletSdkClient(accountManager, keyManager);

  const uca = await client.walletCreateUca({
    ucaId: "uca_tx_demo_001",
    displayName: "Tx UCA Demo"
  });
  await client.walletBindPersona({
    ucaId: uca.ucaId,
    domain: "novovm_mainnet",
    chainId: "mainnet",
    address: "novovm_persona_demo_01",
    setDefault: true
  });
  await client.walletBindPersona({
    ucaId: uca.ucaId,
    domain: "evm_plugin",
    chainNamespace: "eip155",
    chainId: "1",
    address: "0x1111111111111111111111111111111111111111",
    setDefault: true
  });

  await client.walletGenerateKey({
    ucaId: uca.ucaId,
    domain: "novovm_mainnet",
    chainId: "mainnet",
    label: "novovm_default",
    setDefault: true,
    password: "Password_123"
  });
  await client.walletGenerateKey({
    ucaId: uca.ucaId,
    domain: "evm_plugin",
    chainNamespace: "eip155",
    chainId: "1",
    label: "evm_default",
    setDefault: true,
    password: "Password_123"
  });

  const novovmTx = await client.walletNovovmTransferByUca({
    ucaId: uca.ucaId,
    standard: "native",
    assetId: "NOVO",
    to: "novovm_receiver_demo_01",
    amount: "1000000",
    password: "Password_123",
    waitForFinal: true,
    pollIntervalMs: 20,
    maxPolls: 8
  });

  const evmTx = await client.walletEvmTransferByUca({
    ucaId: uca.ucaId,
    standard: "erc20",
    assetId: "USDT",
    to: "0x2222222222222222222222222222222222222222",
    amount: "2500000",
    gasPolicy: {
      gasLimit: "70000",
      maxFeePerGas: "20000000000",
      maxPriorityFeePerGas: "1500000000"
    },
    password: "Password_123",
    waitForFinal: true,
    pollIntervalMs: 20,
    maxPolls: 8
  });

  console.log(
    JSON.stringify(
      {
        ucaId: uca.ucaId,
        novovmTx: {
          txHash: novovmTx.submit.txHash,
          final: novovmTx.finalStatus?.status
        },
        evmTx: {
          txHash: evmTx.submit.txHash,
          final: evmTx.finalStatus?.status
        }
      },
      null,
      2
    )
  );
}

main().catch((err) => {
  console.error(err);
});
