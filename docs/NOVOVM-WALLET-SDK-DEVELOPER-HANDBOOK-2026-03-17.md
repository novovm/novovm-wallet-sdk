# NOVOVM Wallet SDK Developer Handbook (2026-03-17)

## 1. Positioning
- This SDK serves:
  - `[NOVOVM-MAINNET]` native mainnet capability
  - `[EVM-PLUGIN]` plugin compatibility capability
  - `external_chain` tooling layer (BTC/Solana/TON/TRON/EVM external)
- Principle: mainnet and plugin co-exist, not either-or.
- Independence rule:
  - This SDK is an independent client SDK package for mobile/desktop/server apps.
  - It does not require a local `superVM` process to run.
  - Cryptography/signing/proof are local-first; networking is only for chain RPC/query/broadcast.
  - If your app already embeds a host runtime (any runtime), use in-process transport adapter.

## 2. Quick Start

### 2.1 Install and Build
```bash
cd packages/sdk-ts
npm install
npm run build
```

### 2.2 Client Initialization (In-Process Preferred, No superVM Hard Dependency)
```ts
import { WalletSdkClient } from "@novovm/wallet-sdk";

const hostRuntime = {
  async handleJsonRpc(payload) {
    // Replace with your own in-process runtime adapter.
    // This is NOT a required dependency on "superVM".
    return yourRuntime.handleJsonRpc(payload);
  }
};

const client = new WalletSdkClient({
  rpcTransport: {
    async send(payload) {
      return hostRuntime.handleJsonRpc(payload);
    }
  }
});
```

### 2.3 Optional Remote RPC Mode
```ts
const client = new WalletSdkClient({
  endpoint: "http://127.0.0.1:9899"
});
```

### 2.4 Domain Discovery (Strongly Recommended)
```ts
const surface = await client.getSurfaceMap();
const domain = await client.getMethodDomain("eth_getBalance");
```

## 3. Integration Modes

### 3.1 Remote RPC Mode
- Use `endpoint` for `wallet_*`, `eth_*`, and `web300*`.
- `endpoint` is optional and only needed when your runtime is out-of-process.

### 3.2 Local-First Mode (Recommended)
- Inject managers for offline-first execution:
  - `accountManager`
  - `keyManager`
  - `localSecurityManager`
- `endpoint` is optional in this mode.

### 3.3 External-Chain Tooling Mode
- Route `walletExt*` to local external connectors via `externalRouter`.
- Current connectors: `evm/btc/solana/ton/tron`.

## 4. One-Call Transfer Flows

### 4.1 UCA One-Call Transfer (Mainnet / EVM Plugin)
```ts
await client.walletNovovmTransferByUca({
  ucaId: "uca_001",
  standard: "native",
  assetId: "NOVO",
  to: "novovm_receiver",
  amount: "1000000",
  password: "Password_123",
  waitForFinal: true
});
```

```ts
await client.walletEvmTransferByUca({
  ucaId: "uca_001",
  standard: "erc20",
  assetId: "USDT",
  to: "0x2222....",
  amount: "1000000",
  password: "Password_123",
  waitForFinal: true
});
```

### 4.2 Key Lite One-Call Transfer
```ts
await client.walletTransferWithKeyLiteSigner({
  transfer,
  liteSigner,
  signerMode: "airgap_qr",
  waitForFinal: true
});
```

## 5. Progress and Status (For DApp UX)
- Progress callback: `onProgress`
- Status callback: `onStatus`
- Canonical status field: `canonicalStatus`

Recommended helpers:
- `mapProgressEventToUiState(...)`
- `mapRawTxStatusToCanonical(...)`

## 6. UCA Transfer Policy
- Inject `ucaTransferPolicyResolver` for pre-signing guardrails:
  - `allowedDomains`
  - `allowedChains`
  - `allowlistTo / denylistTo`
  - `maxAmountPerTxByAsset`

```ts
client.setUcaTransferPolicyResolver((ucaId) => ({
  allowedDomains: ["evm_plugin"],
  allowedChains: ["1"],
  allowlistTo: ["0x2222...."],
  maxAmountPerTxByAsset: { USDT: "5000000" }
}));
```

## 7. Privacy and Cryptography
- Encryption/signing/proof is local by default.
- AOEM first, local fallback if unavailable.
- Sensitive fields (password/key materials) must not enter remote RPC path.

## 8. Auto-Upgrade (User Side)
- Offline update executor is provided in TS and Rust:
  - manifest signature check
  - artifact hash check
  - compatibility check
  - rollback on failure

## 9. Example Entry Points
- `examples/ts/quickstart.ts`
- `examples/ts/local_account_key_client_demo.ts`
- `examples/ts/wallet_transfer_by_uca_demo.ts`
- `examples/ts/wallet_transfer_key_lite_one_call_demo.ts`
- `examples/ts/uca_transfer_policy_demo.ts`
- `examples/ts/external_asset_router_demo.ts`

## 10. Production Advice (Minimal)
- Use `call(...)` silent fast path by default.
- Use `callWithProgress(...)` only for UI use-cases.
- Always do domain discovery and policy checks before signing.
