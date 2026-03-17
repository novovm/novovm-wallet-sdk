# novovm-wallet-sdk
NOVOVM Wallet SDK for SuperVM mainnet and plugin domains (EVM-compatible).

## Positioning
- SuperVM mainnet is the only host chain domain.
- EVM is a plugin compatibility domain, not a separate chain in this project.
- Wallet developers use one SDK and route by method-domain introspection.

## Independence (Important)
- This is an independent SDK package, usable directly in mobile/desktop/server apps.
- No mandatory local `superVM` process dependency.
- Crypto/sign/proof flows are local-first by default.
- Network/RPC is optional and only needed for query/broadcast or remote runtime mode.

## Monorepo Layout
- `specs/`: protocol and JSON-RPC compatibility spec
- `packages/sdk-ts/`: TypeScript SDK
- `packages/key-sdk-lite-ts/`: hardware key lite TypeScript interface
- `crates/sdk-rust/`: Rust SDK
- `crates/key-sdk-lite-rust/`: hardware key lite Rust interface
- `crates/aoem-ffi-lite/`: AOEM FFI Lite dynamic library (`cdylib`)
- `examples/`: quickstart examples
- `docs_CN/`: project rules and architecture docs
- `scripts/`: build helpers (`aoem-ffi-lite` cross-target build scripts)

## Core APIs (V1)
- Domain discovery:
  - `novovm_getSurfaceMap`
  - `novovm_getMethodDomain`
- Mainnet:
  - `getBlock`, `getTransaction`, `getReceipt`, `getBalance`
- WEB30 feature surface:
  - DAO voting: `web3003_listProposals`, `web3003_getProposal`, `web3003_castVote`, `web3003_getVoteReceipt`
  - DEX AMM atomic swap: `web3009_getPoolState`, `web3009_quoteSwap`, `web3009_buildAtomicSwap`, `web3009_executeAtomicSwap`
- Dual-track price display: `novovm_getDualTrackPrice`, `novovm_getDualTrackPrices`
- EVM plugin compatibility:
  - reads: `eth_chainId`, `eth_blockNumber`, `eth_getBalance`, `eth_call`, `eth_feeHistory`
  - writes: `eth_sendRawTransaction`, `eth_sendTransaction`
- Unified multi-currency (hosted + external tooling):
  - `wallet_getPortfolio`, `wallet_getAssetBalance`
  - `wallet_buildAssetTransfer`, `wallet_submitAssetTransfer`, `wallet_getAssetTxStatus`
  - one-call flow: `walletTransferWithSigner(...)` (`build -> sign -> submit -> track`)
  - key-lite signer adapter: `createTransferSignerFromKeyLite(...)`
  - `wallet_ext_getBalance`, `wallet_ext_buildUnsignedTransfer`, `wallet_ext_broadcastSignedTx`
  - direct external EVM connector (SDK local helper):
    - TS: `ExternalEvmRpcConnector`
    - Rust: `ExternalEvmRpcConnector`
    - methods: `getBalance/buildUnsignedTransfer/broadcastSignedTx/getTxStatus`
  - direct external BTC connector (SDK local helper):
    - TS: `ExternalBtcRpcConnector`
    - Rust: `ExternalBtcRpcConnector`
    - methods: `getAddressBalanceSats/buildUnsignedTransfer(psbt)/broadcastSignedTx/getTxStatus`
  - direct external Solana connector (SDK local helper):
    - TS: `ExternalSolanaRpcConnector`
    - Rust: `ExternalSolanaRpcConnector`
    - methods: `getBalance/buildUnsignedTransfer/broadcastSignedTx/getTxStatus`
  - direct external TON connector (SDK local helper):
    - TS: `ExternalTonRpcConnector`
    - methods: `getAddressBalance/buildUnsignedTransfer/broadcastSignedTx/getTxStatus`
  - direct external TRON connector (SDK local helper):
    - TS: `ExternalTronRpcConnector`
    - methods: `getBalance/buildUnsignedTransfer/broadcastSignedTx/getTxStatus`
  - unified external multi-chain router:
    - TS: `ExternalAssetRouter`
    - Rust: `ExternalAssetRouter`
    - one schema for `getBalance/buildUnsignedTransfer/broadcastSignedTx/getTxStatus` across EVM/BTC/Solana/TON/TRON
  - wallet-ext local routing (no backend dependency):
    - TS `WalletSdkClient` can inject `externalRouter` and route `walletExt*` to local connectors
    - Rust `ExternalAssetRouter` provides `wallet_ext_*` wrapper methods with the same semantics
  - unified external connector error:
    - TS: `ExternalConnectorError` (`HTTP_ERROR/RPC_ERROR/INVALID_RESPONSE/TRANSPORT_ERROR/UNSUPPORTED`)
- Progress reporting (developer UX):
  - generic: `callWithProgress(...)`
  - tx tracking: `walletSubmitAssetTransferWithProgress(...)`
  - UI mapping helper: `mapProgressEventToUiState(...)`
  - status normalization: `mapRawTxStatusToCanonical(...)`, `canonicalTxStatusLabel(...)`
  - direct status callback: `walletTransferWithSigner(..., onStatus)` / `walletSubmitAssetTransferWithProgress(..., onStatus)`
  - direct return summary: `submitStatusSummary/finalStatusSummary` in transfer APIs
  - one-call UCA local transfer:
    - `walletTransferByUcaWithLocalSigner(...)`
    - `walletNovovmTransferByUca(...)`
    - `walletEvmTransferByUca(...)`
    - optional UCA policy guard: inject `ucaTransferPolicyResolver` to enforce allowlist/amount/domain/chain constraints before signing
  - one-call key-lite transfer:
    - `walletTransferWithKeyLiteSigner(...)`
  - Rust parity:
    - `wallet_submit_asset_transfer_with_progress_and_status(...)` + `WalletSubmitWithProgressResult`
    - `wallet_transfer_with_signer_and_status(...)` + `WalletTransferWithSignerResult`
  - Rust key-lite adapter:
    - `wallet_transfer_with_key_lite_signer_and_status(...)`
    - `sign_transfer_request_with_key_lite(...)`
    - `wallet_transfer_with_airgap_qr_bridge_and_status(...)`
    - `wallet_transfer_with_usb_session_bridge_and_status(...)`
- Production resilience (SDK-side):
  - `WalletSdkClient` (TS/Rust) built-in retry policy (`maxAttempts/baseDelay/maxDelay`)
  - circuit breaker policy (`failureThreshold/openMs`)
  - applied to both single-call and batch JSON-RPC paths
  - no default runtime logging/metrics path (silent production profile)
  - default `call(...)` uses silent fast-path (no progress event construction)
  - `callWithProgress(...)` only used when DApp explicitly requests progress UX
- Unified user identity:
  - `wallet_userRegister`, `wallet_userGetProfile`, `wallet_userUpdateProfile`
  - `wallet_userSetKycPreference` (optional KYC), `wallet_userChangePassword`
  - local-first mode: inject `LocalSecurityManager` into `WalletSdkClient` to run identity operations offline
- UCA + Persona account graph:
  - TS local manager: `AccountManager` (`packages/sdk-ts/src/account_manager.ts`)
  - RPC surface: `wallet_createUca`, `wallet_getUca`, `wallet_listUcas`, `wallet_updateUca`, `wallet_deleteUca`
  - Persona mapping: `wallet_bindPersona`, `wallet_unbindPersona`, `wallet_setDefaultPersona`, `wallet_getPersona`, `wallet_listPersonas`, `wallet_resolveUcaByPersona`
  - local-first mode: inject `accountManager` into `WalletSdkClient` to route all `wallet_*Uca/Persona` APIs offline
- Key manager (auto + manual + encrypted store):
  - TS local manager: `KeyManager` (`packages/sdk-ts/src/key_manager.ts`)
  - local lifecycle: generate/import/list/set-default/rotate/delete + encrypted backup export/import
  - RPC surface: `wallet_generateKey`, `wallet_importKey`, `wallet_listKeys`, `wallet_getKeyMeta`, `wallet_setDefaultKey`, `wallet_rotateKey`, `wallet_deleteKey`, `wallet_exportKeyBackup`, `wallet_importKeyBackup`
  - local-first mode: inject `keyManager` into `WalletSdkClient` to route all `wallet_*Key*` APIs offline
  - local-only secret fields: `password/exportPassword/storePassword/policyOverride` are consumed locally and stripped from remote RPC path
  - transfer signer adapter: `createTransferSignerFromKeyManager(...)` (`packages/sdk-ts/src/key_manager_signer.ts`)
  - default key-scope guard: strict domain + chain checks before signing
  - AOEM-first sign path: if global AOEM bridge provides `signDigest`, signer uses AOEM first and falls back to local signer on failure
  - optional post-sign verify: if bridge provides `verifyDigest`, signer verifies after signing (`verifyAfterSign=true`)
  - domain-aware signed payload envelopes:
    - `novovm_wallet_evm_signed_payload_v1`
    - `novovm_wallet_novovm_signed_payload_v1`
    - fallback `novovm_wallet_key_signed_payload_v2`
  - payload carries `signatureFormat/signatureEncoding/signPath/recovery/verification`
  - local validator: `validateSignedPayloadForRequest(...)` to enforce payload/request consistency before submit
- Local data privacy / ZK protection:
  - `sdk_getLocalDataProtectionPolicy`, `sdk_setLocalDataProtectionPolicy`
  - `sdk_protectLocalData`, `sdk_recoverLocalData`, `sdk_getLocalDataSeal`
  - `sdk_generateLocalDataZkProof`, `sdk_verifyLocalDataZkProof`
  - Rust local security currently supports AOEM bulletproof/ringct/groth16 prove+verify auto paths with local fallback
  - local-first mode: `WalletSdkClient` can route local privacy methods to `LocalSecurityManager` (offline)
- Local runnable security modules (offline):
  - TS: `LocalSecurityManager` in `packages/sdk-ts/src/local_security.ts`
  - TS AOEM proof provider: `createAoemProofProvider` in `packages/sdk-ts/src/aoem_provider.ts`
  - Rust: `local_security` module in `crates/sdk-rust/src/local_security.rs`
  - both support snapshot persistence:
    - TS: `exportSnapshot/importSnapshot/saveToStorage/loadFromStorage`
  - Rust: `export_json/import_json/save_to_file/load_from_file`

AOEM provider wiring (TS, minimal):

```ts
import {
  LocalSecurityManager,
  createAoemProofProvider,
  setAoemBridgeToGlobal
} from "@novovm/wallet-sdk";

const aoemBridge = (globalThis as any).__NOVOVM_AOEM_BRIDGE;
setAoemBridgeToGlobal(aoemBridge);
const mgr = new LocalSecurityManager({
  aoemProofProvider: aoemBridge ? createAoemProofProvider(aoemBridge) : undefined
});
```
- Core SDK auto-upgrade control plane:
  - `sdk_getUpgradePolicy`, `sdk_setUpgradePolicy`
  - `sdk_getCurrentVersions`, `sdk_checkForUpdate`, `sdk_applyUpdate`
  - local offline engine (SDK-side):
    - TS: `sdkPrepareOfflineUpdatePlan(...)`, `sdkExecuteOfflineUpdatePlan(...)`
    - Rust: `update_engine::prepare_offline_update_plan(...)`, `update_engine::execute_prepared_update_plan(...)`

## Quick Start
TypeScript:

```bash
cd packages/sdk-ts
npm install
npm run build
```

Client transport modes:
- In-process direct call (recommended): pass `rpcTransport` to `WalletSdkClient` and call host runtime directly.
- Remote RPC mode (optional): pass `endpoint` (for example `http://127.0.0.1:9899`) when SDK and runtime are in different processes/machines.

Download/install details:
- `docs/NOVOVM-WALLET-SDK-DOWNLOAD-INSTALL-GUIDE-2026-03-17.md`
- `docs/NOVOVM-WALLET-SDK-VERSION-NOTES-2026-03-17.md`

Rust:

```bash
cargo check --manifest-path crates/sdk-rust/Cargo.toml
```

Examples:
- `examples/ts/quickstart.ts`: RPC + local security minimum flow
- `examples/ts/key_manager_signer_demo.ts`: KeyManager + AOEM-first sign + signed-payload validate flow
- `examples/ts/key_manager_dual_domain_demo.ts`: novovm_mainnet + evm_plugin dual-domain sign envelope compare
- `examples/ts/local_account_key_client_demo.ts`: `WalletSdkClient + AccountManager + KeyManager` full offline account/key lifecycle
- `examples/ts/wallet_transfer_by_uca_demo.ts`: one-call UCA transfer for both `novovm_mainnet` and `evm_plugin`
- `examples/ts/uca_transfer_policy_demo.ts`: UCA transfer policy guard demo (allowlist + max amount)
- `examples/ts/wallet_transfer_key_lite_one_call_demo.ts`: one-call key-lite transfer flow (`build -> sign -> submit -> track`)
- `examples/ts/wallet_transfer_progress_demo.ts`: build/sign/submit/status full progress flow (local mock client)
- `examples/ts/wallet_transfer_progress_dual_domain_demo.ts`: dual-domain progress flow + UI phase mapping
- `examples/ts/dapp_ui_minimal_demo.ts`: minimal DApp UI state integration (progress + canonical tx status)
- `examples/ts/wallet_transfer_status_callback_demo.ts`: direct canonical status callback integration
- `examples/ts/client_resilience_demo.ts`: retry + circuit-breaker behavior demo
- `examples/ts/local_identity_privacy_demo.ts`: offline user identity + local data privacy + zk proof flow
- `examples/ts/update_offline_plan_demo.ts`: offline update plan + execute (manifest/hash/rollback hooks)
- `examples/rust/client_resilience_demo.rs`: retry + circuit-breaker behavior demo
- `examples/rust/local_identity_privacy_demo.rs`: offline user identity + local privacy flow via `WalletSdkClient + LocalSecurityManager`
- `examples/rust/update_offline_execute_demo.rs`: execute prepared offline plan with rollback applier trait
- `examples/ts/external_evm_connector_demo.ts`: direct external EVM connector flow
- `examples/ts/external_btc_connector_demo.ts`: direct external BTC connector flow (balance + psbt build)
- `examples/ts/external_solana_connector_demo.ts`: direct external Solana connector flow (balance + unsigned transfer build)
- `examples/ts/external_ton_connector_demo.ts`: direct external TON connector flow (chain info + unsigned transfer build)
- `examples/ts/external_tron_connector_demo.ts`: direct external TRON connector flow (node info + unsigned transfer build)
- `examples/ts/external_asset_router_demo.ts`: unified EVM/BTC/Solana/TON/TRON routing with one input/output schema
- `examples/ts/external_wallet_ext_client_demo.ts`: `WalletSdkClient + externalRouter` local wallet-ext routing flow
- `examples/rust/tx_status_mapping_demo.rs`: canonical status normalization and label mapping
- `examples/rust/wallet_transfer_with_signer_demo.rs`: one-call transfer flow (`build -> sign -> submit`) with progress + status callback
- `examples/rust/key_lite_transfer_signer_demo.rs`: key-lite signer direct adapter to one-call transfer flow
- `examples/rust/key_lite_ab_bridge_demo.rs`: key-lite A/B bridge minimal flow (QR shards + USB session)
- `examples/rust/wallet_transfer_with_device_bridge_demo.rs`: wallet transfer direct by A/B device bridges (no manual signer assembly)
- `examples/rust/external_evm_connector_demo.rs`: direct external EVM connector flow
- `examples/rust/external_btc_connector_demo.rs`: direct external BTC connector flow (balance + psbt build)
- `examples/rust/external_solana_connector_demo.rs`: direct external Solana connector flow (balance + unsigned transfer build)
- `examples/rust/external_asset_router_demo.rs`: unified EVM/BTC/Solana routing with one input/output schema
- `examples/rust/external_wallet_ext_router_demo.rs`: `wallet_ext_*` wrappers on top of unified external router
- `cargo run -p aoem-ffi-lite --example ffi_lite_probe`: FFI Lite export probe

## Rules
See:
- `docs_CN/NOVOVM-WALLET-SDK-DEVELOPMENT-RULES-2026-03-16.md`
- `docs_CN/NOVOVM-WALLET-SDK-PANORAMA-ARCH-2026-03-16.md`
- `docs_CN/NOVOVM-KEY-SDK-LITE-PANORAMA-2026-03-17.md`
- `docs_CN/NOVOVM-WALLET-SDK-CORE-AUTO-UPGRADE-SCHEME-2026-03-17.md`
- `docs_CN/NOVOVM-AOEM-FFI-LITE-BUILD-RUNBOOK-2026-03-17.md`

## Key SDK Lite Notes
- A-mode QR sharding: `encodeSignIntentFrames/decodeSignIntentFromFrames`.
- B-mode USB session flow: `UsbSignSession/createUsbSessionSigner`.
- Unified router helpers: `createAirGapQrShardedSigner/createUsbSignerBySession`.
- Driver-facing bridges: `PollingQrFramesBridge`, `UsbByteSessionBridge`.
- Hardware adapters: `WebSerialLineTransport`, `WebHidPacketTransport`.
- Rust key-lite A/B primitives:
  - `encode_sign_intent_frames/decode_sign_intent_from_frames`
  - `sign_intent_via_airgap_qr_shards(...)`
  - `UsbSignSession + sign_intent_via_usb_session(...)`
  - driver adapters: `PollingQrFramesBridge`, `UsbByteSessionBridge`
  - transport adapters: `WebSerialLineTransport`, `WebHidPacketTransport`
