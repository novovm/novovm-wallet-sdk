import { ExternalBtcRpcConnector } from "../../packages/sdk-ts/src";

async function main() {
  const endpoint = process.env.NOVOVM_EXTERNAL_BTC_RPC || "http://127.0.0.1:8332";
  const connector = new ExternalBtcRpcConnector({
    endpoint,
    headers: process.env.NOVOVM_EXTERNAL_BTC_AUTH
      ? { authorization: `Basic ${process.env.NOVOVM_EXTERNAL_BTC_AUTH}` }
      : undefined
  });

  const chain = await connector.getChain();
  const blockCount = await connector.getBlockCount();
  console.log("chain=", chain);
  console.log("blockCount=", blockCount);

  const address =
    process.env.NOVOVM_EXTERNAL_BTC_ADDRESS || "bc1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqwly6gy";
  const balanceSats = await connector.getAddressBalanceSats(address);
  console.log("balanceSats=", balanceSats);

  const unsigned = await connector.buildUnsignedTransfer({
    toAddress: address,
    amountSats: "546"
  });
  console.log("unsignedTransfer=", unsigned);

  // broadcastSignedTx / getTxStatus need a real signed raw transaction hex.
  // const submit = await connector.broadcastSignedTx("020000...");
  // const status = await connector.getTxStatus(submit.txid);
  // console.log(submit, status);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
