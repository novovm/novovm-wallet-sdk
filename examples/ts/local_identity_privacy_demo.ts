import { LocalSecurityManager, WalletSdkClient } from "../../packages/sdk-ts/src";

async function main(): Promise<void> {
  const localSecurity = new LocalSecurityManager();
  const client = new WalletSdkClient({
    endpoint: "http://127.0.0.1:0",
    localSecurityManager: localSecurity
  });

  const reg = await client.userRegister({
    username: "alice",
    displayName: "Alice",
    password: "Alice#2026",
    kycMode: "none"
  });
  const userId = reg.userId;

  await client.userUpdateProfile({
    userId,
    locale: "zh-CN",
    email: "alice@example.invalid"
  });

  const policy = await client.sdkGetLocalDataProtectionPolicy({ userId });
  await client.sdkSetLocalDataProtectionPolicy({
    userId,
    policy: { ...policy, zkProofType: "bulletproof", aoemPreferred: true }
  });

  await client.sdkProtectLocalData({
    userId,
    password: "Alice#2026",
    dataId: "profile_note",
    plainText: "wallet sdk local-only secret"
  });

  const recovered = await client.sdkRecoverLocalData({
    userId,
    password: "Alice#2026",
    dataId: "profile_note",
    cipherText: "",
    nonce: ""
  });

  const proof = await client.sdkGenerateLocalDataZkProof({
    userId,
    dataId: "profile_note",
    challenge: "demo-challenge-2026",
    proofType: "bulletproof"
  });
  const verified = await client.sdkVerifyLocalDataZkProof({
    userId,
    dataId: "profile_note",
    challenge: "demo-challenge-2026",
    proofBundle: proof
  });

  process.stdout.write(
    JSON.stringify(
      {
        userId,
        recovered,
        proofType: proof.proofType,
        verified
      },
      null,
      2
    ) + "\n"
  );
}

main().catch((err) => {
  process.stderr.write(String(err?.stack ?? err) + "\n");
  process.exitCode = 1;
});
