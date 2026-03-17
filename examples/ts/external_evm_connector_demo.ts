import { ExternalEvmRpcConnector } from "../../packages/sdk-ts/src";

async function main() {
  const endpoint = process.env.NOVOVM_EXTERNAL_EVM_RPC || "http://127.0.0.1:8545";
  const connector = new ExternalEvmRpcConnector({ endpoint });

  const chainId = await connector.ethChainId();
  console.log("chainId=", chainId);

  const owner = process.env.NOVOVM_EXTERNAL_EVM_OWNER || "0x0000000000000000000000000000000000000000";
  const balance = await connector.getBalance(owner, "latest");
  console.log("balance=", balance);

  const unsigned = await connector.buildUnsignedTransfer({
    from: owner,
    to: "0x0000000000000000000000000000000000000001",
    amountWei: "0x0"
  });
  console.log("unsignedTransfer=", unsigned);

  // broadcastSignedTx / getTxStatus need a real signed raw tx.
  // const out = await connector.broadcastSignedTx("0x...");
  // console.log(out);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

