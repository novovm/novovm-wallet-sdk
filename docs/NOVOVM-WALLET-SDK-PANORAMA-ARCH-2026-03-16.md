# NOVOVM Wallet SDK Panorama Architecture (2026-03-16)

## 1. Goal
- Deliver one unified wallet SDK that hides mainnet and plugin integration complexity.
- Serve two co-existing domains:
  - `[NOVOVM-MAINNET]` native mainnet domain
  - `[EVM-PLUGIN]` EVM compatibility plugin domain

## 2. Domain Boundaries (Hard Constraints)
- `SuperVM/NOVOVM mainnet` is the only primary chain body.
- `EVM` in this project is a compatibility plugin domain only, never a replacement main chain.
- SDK must keep domain discovery:
  - `novovm_getSurfaceMap`
  - `novovm_getMethodDomain`

## 3. Architecture Mainline
1. Domain Router: route by method and policy to mainnet domain or plugin domain.
2. Unified Account Graph: `UCA` as root identity plus multi-chain Persona mappings.
3. Crypto Provider: `AOEM FFI first`, local software fallback.
4. Signer Router: unify A (air-gap QR), B (USB-C), C (local) signing abstractions.
5. Multi-Currency Asset Plane: unified balance/transfer APIs across hosted and external chains.
6. Core Updater Plane: SDK core auto-update, rollback, and channel policy.
7. User Identity Plane: registration/profile/password and optional KYC.
8. Local Privacy Plane: local encryption, privacy commitments, and ZK proofs.
9. Progress and UX Plane: progress stream for queries and transactions.
10. Policy Engine: domain isolation, permissions, nonce, fee, and risk controls.

## 4. Directory Responsibilities
- `specs/jsonrpc/`: method and error contracts
- `packages/sdk-ts/`: frontend and Node integration
- `crates/sdk-rust/`: backend and trading-system integration
- `examples/`: runnable minimal examples
- `docs_CN/`: Chinese design docs and migration ledgers
- `docs/`: public English docs

## 5. Performance Strategy
- Batch JSON-RPC by default.
- Connection reuse by default.
- Raw transaction path preferred for write operations.
- Cryptography and verification should prioritize AOEM parallel capabilities.

## 6. Multi-Currency and External Tooling Boundaries
- Hosted domains:
  - `[NOVOVM-MAINNET]`
  - `[EVM-PLUGIN]`
- Non-hosted chains:
  - integrated through `wallet_ext_*` tooling, with explicit connector boundary.
- Unified asset APIs:
  - `wallet_getPortfolio`
  - `wallet_getAssetBalance`
  - `wallet_buildAssetTransfer`
  - `wallet_submitAssetTransfer`
  - `wallet_getAssetTxStatus`

## 7. Core Auto-Upgrade Boundaries
- Control-plane APIs:
  - `sdk_getUpgradePolicy`
  - `sdk_setUpgradePolicy`
  - `sdk_getCurrentVersions`
  - `sdk_checkForUpdate`
  - `sdk_applyUpdate`
- Security chain:
  - manifest signature validation
  - artifact hash validation
  - compatibility and health checks
  - automatic rollback on activation failure

## 8. Progress Event Boundaries
- Progress events are local SDK semantics and do not change JSON-RPC wire protocol.
- Query stages: `start/request_sent/response_received/done|failed`.
- Transaction stages: `start/submitted/polling/confirmed|failed`.
- Every event must carry `flowId`.

## 9. User Identity and Local Privacy Boundaries
- Identity layer improves wallet product UX and does not override on-chain account semantics.
- KYC is optional and must not be mandatory.
- Local data protection modes:
  - `aead` (default)
  - `privacy_commitment` (optional)
  - `privacy_zk` (optional)

## 10. Versioning Strategy
- Freeze V1 contracts first to avoid API churn.
- Additive evolution first (new fields/new methods), avoid breaking renames.

## 11. Related Design Document
- Evaluation + architecture + function matrix + roadmap:
  - `NOVOVM-WALLET-SDK-CRYPTO-ACCOUNT-ARCH-FUNCTION-MATRIX-2026-03-16.md`
