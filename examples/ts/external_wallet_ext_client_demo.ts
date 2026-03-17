import {
  ExternalAssetRouter,
  ExternalBtcRpcConnector,
  ExternalEvmRpcConnector,
  ExternalSolanaRpcConnector,
  WalletSdkClient
} from "../../packages/sdk-ts/src";

async function main() {
  const router = new ExternalAssetRouter({
    evm: new ExternalEvmRpcConnector({
      endpoint: process.env.NOVOVM_EXTERNAL_EVM_RPC || "http://127.0.0.1:8545"
    }),
    btc: new ExternalBtcRpcConnector({
      endpoint: process.env.NOVOVM_EXTERNAL_BTC_RPC || "http://127.0.0.1:8332",
      headers: process.env.NOVOVM_EXTERNAL_BTC_AUTH
        ? { authorization: `Basic ${process.env.NOVOVM_EXTERNAL_BTC_AUTH}` }
        : undefined
    }),
    solana: new ExternalSolanaRpcConnector({
      endpoint: process.env.NOVOVM_EXTERNAL_SOLANA_RPC || "http://127.0.0.1:8899"
    })
  });

  const client = new WalletSdkClient({
    endpoint: "http://127.0.0.1:0",
    externalRouter: router
  });

  const evmOwner = process.env.NOVOVM_EXTERNAL_EVM_OWNER || "0x0000000000000000000000000000000000000000";
  const evmBalance = await client.walletExtGetBalance({
    connector: "evm",
    chain: "1",
    assetId: "ETH",
    owner: evmOwner
  });
  console.log("evmBalance=", evmBalance);

  const solOwner =
    process.env.NOVOVM_EXTERNAL_SOLANA_OWNER || "11111111111111111111111111111111";
  const solUnsigned = await client.walletExtBuildUnsignedTransfer({
    connector: "solana",
    chain: "solana-mainnet-beta",
    assetId: "SOL",
    from: solOwner,
    to: solOwner,
    amount: "1"
  });
  console.log("solUnsigned=", solUnsigned);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
