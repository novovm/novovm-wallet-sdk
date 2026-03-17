import { ExternalTronRpcConnector } from "../../packages/sdk-ts/src";

async function main() {
  const tron = new ExternalTronRpcConnector({
    endpoint: "http://127.0.0.1:18090"
  });

  try {
    const nodeInfo = await tron.getNodeInfo();
    console.log("tron_node_info:", nodeInfo);
  } catch (err) {
    console.log("tron_node_info_error:", (err as Error).message);
  }

  try {
    const unsigned = await tron.buildUnsignedTransfer({
      from: "TFromAddressDemo",
      to: "TToAddressDemo",
      amountSun: "1000000"
    });
    console.log("tron_unsigned_transfer:", unsigned);
  } catch (err) {
    console.log("tron_unsigned_transfer_error:", (err as Error).message);
  }
}

main().catch((err) => {
  console.error(err);
});
