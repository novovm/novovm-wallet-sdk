# NOVOVM Wallet SDK Core Auto-Upgrade Scheme (2026-03-17)

## 1. Goal
- Provide secure, rollback-capable, offline-distributable SDK auto-upgrade.
- Scope:
  - `wallet-sdk` (TS/Rust)
  - `key-sdk-lite` (TS/Rust)
  - `aoem_ffi_lite` local binaries

## 2. Upgrade Layers
1. Metadata layer:
   - signed update manifest
2. Artifact layer:
   - platform package download with hash verification
3. Activation layer:
   - atomic switch, health check, rollback on failure

## 3. Channels
- `stable` (default production)
- `beta` (pre-release)
- `canary` (internal/small traffic)

## 4. Security Requirements
- Manifest signature must pass before upgrade.
- Artifact hash must pass before install.
- Compatibility checks before activation:
  - ABI compatibility
  - method domain compatibility (`novovm_getMethodDomain`)
  - key smoke calls (balance/quote/sign path)

## 5. Rollback
- Keep previous working snapshot for every upgrade.
- Auto rollback on activation failure.
- User can pin a specific version.

## 6. Offline Upgrade
- Offline bundle includes:
  - `manifest.json`
  - `manifest.sig`
  - `artifacts/*`
- Offline import must complete local signature/hash validation.

## 7. Platform Matrix
- Desktop: win-x64 / linux-x64 / linux-arm64 / macos-arm64
- Android: arm64-v8a / armeabi-v7a / x86_64
- iOS: xcframework (arm64 + simulator)

## 8. Runtime Flow
1. Check update by channel
2. Fetch and verify manifest signature
3. Download and verify artifact hash
4. Pre-install in staging
5. Run health checks
6. Atomically switch active pointer
7. Record upgrade audit event

## 9. User Controls
- `auto_upgrade_enabled` (default: true)
- `channel` (default: stable)
- `allow_major_upgrade` (default: false)
- `offline_bundle_only` (default: false)
- `pinned_version` (optional)

## 10. Failure Strategy
- Manifest verification failed: reject and keep current version.
- Hash check failed: delete package and report.
- Health check failed: rollback.
- Continuous failures above threshold: pause auto-upgrade.

## 11. Implemented Code Paths
- TS engine:
  - `packages/sdk-ts/src/update_engine.ts`
  - `prepareOfflineUpdatePlan(...)`
  - `executeOfflineUpdatePlan(...)`
- TS client APIs:
  - `sdkPrepareOfflineUpdatePlan(...)`
  - `sdkExecuteOfflineUpdatePlan(...)`
- Rust engine:
  - `crates/sdk-rust/src/update_engine.rs`
  - `prepare_offline_update_plan(...)`
  - `execute_prepared_update_plan(...)`
  - `verify_manifest_signature_ed25519(...)`
