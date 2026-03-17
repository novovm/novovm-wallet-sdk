import { ExternalTonRpcConnector } from "../../packages/sdk-ts/src";

async function main() {
  const ton = new ExternalTonRpcConnector({
    endpoint: "http://127.0.0.1:18081/jsonrpc"
  });

  try {
    const chainInfo = await ton.getMasterchainInfo();
    console.log("ton_masterchain_info:", chainInfo);
  } catch (err) {
    console.log("ton_masterchain_info_error:", (err as Error).message);
  }

  try {
    const unsigned = await ton.buildUnsignedTransfer({
      from: "EQDdemo_from_address",
      to: "EQDdemo_to_address",
      amountNano: "1000000000"
    });
    console.log("ton_unsigned_transfer:", unsigned);
  } catch (err) {
    console.log("ton_unsigned_transfer_error:", (err as Error).message);
  }
}

main().catch((err) => {
  console.error(err);
});
