import {
  AccountManager,
  KeyManager,
  WalletSdkClient,
  UcaTransferPolicy
} from "../../packages/sdk-ts/src";

async function main() {
  const accountManager = new AccountManager();
  const keyManager = new KeyManager();

  const policyByUca = new Map<string, UcaTransferPolicy>();
  const client = new WalletSdkClient({
    endpoint: "http://127.0.0.1:0",
    accountManager,
    keyManager,
    ucaTransferPolicyResolver: (ucaId) => policyByUca.get(ucaId)
  });

  const uca = await client.walletCreateUca({
    ucaId: "uca_policy_demo_001"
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
    domain: "evm_plugin",
    chainNamespace: "eip155",
    chainId: "1",
    setDefault: true,
    password: "Password_123"
  });

  policyByUca.set(uca.ucaId, {
    allowedDomains: ["evm_plugin"],
    allowedChains: ["1"],
    allowlistTo: ["0x2222222222222222222222222222222222222222"],
    maxAmountPerTxByAsset: {
      USDT: "5000000"
    }
  });

  try {
    await client.walletEvmTransferByUca({
      ucaId: uca.ucaId,
      standard: "erc20",
      assetId: "USDT",
      to: "0x3333333333333333333333333333333333333333",
      amount: "1000000",
      password: "Password_123"
    });
  } catch (err) {
    console.log("expected_policy_block:", (err as Error).message);
  }
}

main().catch((err) => {
  console.error(err);
});
