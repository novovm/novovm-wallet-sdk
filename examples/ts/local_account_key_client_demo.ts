import { AccountManager, KeyManager, WalletSdkClient } from "../../packages/sdk-ts/src";

async function main() {
  const accountManager = new AccountManager();
  const keyManager = new KeyManager();
  const client = new WalletSdkClient({
    endpoint: "http://127.0.0.1:9899",
    accountManager,
    keyManager
  });

  const uca = await client.walletCreateUca({
    ucaId: "uca_local_demo",
    displayName: "Local Account Demo",
    locale: "zh-CN",
    tags: ["local", "offline"]
  });
  console.log("uca:", uca);

  const persona = await client.walletBindPersona({
    ucaId: uca.ucaId,
    domain: "novovm_mainnet",
    chainId: "mainnet",
    address: "novovm_demo_addr_001",
    keyProfile: "classic",
    setDefault: true
  });
  console.log("persona:", persona.personaId);

  const generated = await client.walletGenerateKey({
    ucaId: uca.ucaId,
    domain: "novovm_mainnet",
    chainId: "mainnet",
    label: "main-generated",
    password: "LocalKeyPwd_123"
  });
  console.log("generated_key:", generated.keyId, generated.algorithm);

  const imported = await client.walletImportKey({
    ucaId: uca.ucaId,
    domain: "evm_plugin",
    chainNamespace: "eip155",
    chainId: "1",
    label: "evm-imported",
    secretMaterial: "11".repeat(32),
    secretEncoding: "hex",
    password: "LocalKeyPwd_123"
  });
  console.log("imported_key:", imported.keyId, imported.domain, imported.chainId);

  const firstPage = await client.walletListUcas({ cursor: "0", limit: 1 });
  console.log("uca_first_page:", firstPage.map((x) => x.ucaId));

  const keys = await client.walletListKeys({ ucaId: uca.ucaId });
  console.log("keys:", keys.map((x) => `${x.keyId}:${x.domain}:${x.chainId}`));

  const backup = await client.walletExportKeyBackup({
    keyId: imported.keyId,
    password: "LocalKeyPwd_123",
    exportPassword: "ExportPkg_123"
  });
  console.log("backup_version:", backup.version);

  const restored = await client.walletImportKeyBackup({
    backup,
    exportPassword: "ExportPkg_123",
    storePassword: "LocalKeyPwd_123",
    setDefault: true,
    labelOverride: "restored-from-backup"
  });
  console.log("restored_key:", restored.keyId, restored.label);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
