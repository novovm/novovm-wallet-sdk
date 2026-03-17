import { LocalSecurityManager, WalletSdkClient } from "../../packages/sdk-ts/src";

async function main() {
  const client = new WalletSdkClient({ endpoint: "http://127.0.0.1:9899" });

  const surface = await client.getSurfaceMap();
  console.log("surface:", surface);

  const domain = await client.getMethodDomain("eth_getBalance");
  console.log("domain(eth_getBalance):", domain);

  const chainId = await client.ethChainId();
  console.log("eth_chainId:", chainId);

  // Local security flow (offline): register -> protect -> change password -> recover -> snapshot
  const sec = new LocalSecurityManager();
  const profile = await sec.registerUser({
    ucaId: "uca_demo",
    username: "alice",
    displayName: "Alice",
    password: "Password_123",
    locale: "zh-CN",
    kycMode: "none"
  });
  await sec.protectLocalData({
    userId: profile.userId,
    password: "Password_123",
    dataId: "wallet_seed",
    plainText: "seed-words-or-secret"
  });
  await sec.changePassword({
    userId: profile.userId,
    oldPassword: "Password_123",
    newPassword: "Password_456",
    reencryptLocalData: true
  });
  const recovered = await sec.recoverLocalData({
    userId: profile.userId,
    password: "Password_456",
    dataId: "wallet_seed"
  });
  console.log("local_recovered:", recovered.plainText);

  const snapshot = sec.exportSnapshot();
  const secReload = LocalSecurityManager.importSnapshot(snapshot);
  const recovered2 = await secReload.recoverLocalData({
    userId: profile.userId,
    password: "Password_456",
    dataId: "wallet_seed"
  });
  console.log("local_recovered_after_reload:", recovered2.plainText);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
