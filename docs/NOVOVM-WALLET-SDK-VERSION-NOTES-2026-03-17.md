# NOVOVM Wallet SDK Version Notes (2026-03-17)

## 1. Versioning Policy
- Semantic Versioning:
  - `MAJOR.MINOR.PATCH`
- Compatibility baseline:
  - Same `MAJOR` => API-level compatibility target.
  - `MINOR` => backward-compatible feature additions.
  - `PATCH` => backward-compatible fixes.

## 2. Current Release
- Version: `1.0.0`
- Date: `2026-03-17`
- Release tag: `v1.0.0`

## 3. Highlights in v1.0.0
- Unified wallet SDK API surface:
  - NOVOVM mainnet + EVM plugin + external-chain tooling.
- Key SDK Lite A/B mode baseline:
  - Airgap QR shard flow.
  - USB session flow.
- Local-first security modules:
  - Key management.
  - User identity local profile.
  - Local data protection and ZK-proof API hooks.
- Progress/status callback surface for DApp UX.
- Auto-upgrade control plane and offline update execution APIs.
- Multi-platform AOEM FFI Lite release assets:
  - Windows/Linux/macOS x64.

## 4. Artifacts in v1.0.0
- `novovm-wallet-sdk-1.0.0.tgz`
- `novovm-key-sdk-lite-1.0.0.tgz`
- `novovm-key-sdk-lite-rust-1.0.0.crate`
- `novovm-wallet-sdk-rust-src-1.0.0.zip`
- `aoem-ffi-lite-windows-x64.dll`
- `aoem-ffi-lite-linux-x64.so`
- `aoem-ffi-lite-macos-x64.dylib`

## 5. Known Constraints
- Rust full package for `novovm-wallet-sdk-rust` is currently distributed as source zip in this release.
- Mobile production deployment should pin version and artifact hash before rollout.

## 6. Upgrade Guidance
- Recommended from pre-1.0 users:
  1. Backup local key/account snapshots.
  2. Upgrade SDK package.
  3. Run API smoke (`getSurfaceMap`, `wallet_getPortfolio`, one transfer dry-run).
  4. Enable gradual rollout with rollback policy.
