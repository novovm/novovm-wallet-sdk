import { ExternalSolanaRpcConnector } from "../../packages/sdk-ts/src";

async function main() {
  const endpoint = process.env.NOVOVM_EXTERNAL_SOLANA_RPC || "http://127.0.0.1:8899";
  const connector = new ExternalSolanaRpcConnector({ endpoint, commitment: "confirmed" });

  const version = await connector.getVersion();
  const slot = await connector.getSlot();
  console.log("version=", version);
  console.log("slot=", slot);

  const owner =
    process.env.NOVOVM_EXTERNAL_SOLANA_OWNER || "11111111111111111111111111111111";
  const balance = await connector.getBalance(owner);
  console.log("balanceLamports=", balance);

  const unsigned = await connector.buildUnsignedTransfer({
    fromPubkey: owner,
    toPubkey: owner,
    lamports: "1"
  });
  console.log("unsignedTransfer=", unsigned);

  // broadcastSignedTx / getTxStatus need a real signed base64 transaction.
  // const submit = await connector.broadcastSignedTx("BASE64_SIGNED_TX");
  // const status = await connector.getTxStatus(submit.signature);
  // console.log(submit, status);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
