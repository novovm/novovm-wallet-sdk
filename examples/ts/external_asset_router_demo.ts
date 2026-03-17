import {
  ExternalAssetRouter,
  ExternalBtcRpcConnector,
  ExternalEvmRpcConnector,
  ExternalSolanaRpcConnector,
  ExternalTonRpcConnector,
  ExternalTronRpcConnector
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
    }),
    ton: new ExternalTonRpcConnector({
      endpoint: process.env.NOVOVM_EXTERNAL_TON_RPC || "http://127.0.0.1:18081/jsonrpc"
    }),
    tron: new ExternalTronRpcConnector({
      endpoint: process.env.NOVOVM_EXTERNAL_TRON_RPC || "http://127.0.0.1:18090"
    })
  });

  const evmOwner = process.env.NOVOVM_EXTERNAL_EVM_OWNER || "0x0000000000000000000000000000000000000000";
  const evmBalance = await router.getBalance({
    connector: "evm",
    chain: "1",
    assetId: "ETH",
    owner: evmOwner
  });
  console.log("evmBalance=", evmBalance);

  const btcAddress =
    process.env.NOVOVM_EXTERNAL_BTC_ADDRESS || "bc1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqwly6gy";
  const btcUnsigned = await router.buildUnsignedTransfer({
    connector: "btc",
    chain: "bitcoin-mainnet",
    assetId: "BTC",
    from: btcAddress,
    to: btcAddress,
    amount: "546"
  });
  console.log("btcUnsigned=", btcUnsigned);

  const solOwner =
    process.env.NOVOVM_EXTERNAL_SOLANA_OWNER || "11111111111111111111111111111111";
  const solUnsigned = await router.buildUnsignedTransfer({
    connector: "solana",
    chain: "solana-mainnet-beta",
    assetId: "SOL",
    from: solOwner,
    to: solOwner,
    amount: "1"
  });
  console.log("solUnsigned=", solUnsigned);

  const tonOwner = process.env.NOVOVM_EXTERNAL_TON_OWNER || "EQDdemo_owner_address";
  const tonBalance = await router.getBalance({
    connector: "ton",
    chain: "ton-mainnet",
    assetId: "TON",
    owner: tonOwner
  });
  console.log("tonBalance=", tonBalance);

  const tronOwner = process.env.NOVOVM_EXTERNAL_TRON_OWNER || "TFromAddressDemo";
  const tronUnsigned = await router.buildUnsignedTransfer({
    connector: "tron",
    chain: "tron-mainnet",
    assetId: "TRX",
    from: tronOwner,
    to: tronOwner,
    amount: "1000000"
  });
  console.log("tronUnsigned=", tronUnsigned);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
