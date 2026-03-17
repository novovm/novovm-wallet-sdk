# NOVOVM Wallet SDK Development Rules (Aligned with SuperVM) - 2026-03-16

## A. Naming and Positioning
- Documentation must explicitly separate:
  - `[NOVOVM-MAINNET]` native mainnet capabilities
  - `[EVM-PLUGIN]` plugin compatibility capabilities
- Never describe plugin capability as a replacement main chain.

## B. Interface Rules
- Keep domain discovery interfaces:
  - `novovm_getSurfaceMap`
  - `novovm_getMethodDomain`
- Any new method must land contract first in `specs/jsonrpc/`, then code.

## C. Non-Negotiable Change Rules
- Do not implicitly rewrite chain semantics in SDK (especially nonce/chain_id).
- Do not auto-mix mainnet and plugin domains.
- Public contract breaking changes require explicit review first.

## D. Performance Rules
- Support batch requests by default.
- Reuse connections by default.
- Prefer raw transaction write path.

## E. Crypto Rules (AOEM First)
- Wallet cryptography should prioritize local `AOEM FFI`.
- If AOEM symbols are temporarily unavailable, software fallback is allowed but must be tracked.
- No silent downgrade to weaker security parameters.

## F. Account Rules (Unified Account as Root)
- `UCA` is the root identity; plugin addresses are Persona views.
- Enforce `1 PersonaAddress -> 1 UCA`.
- Do not let plugin domain bypass UCA control.

## G. Documentation Rules
- Any visible capability change must update:
  - `README.md`
  - `specs/jsonrpc/*`
  - `docs_CN/*`
  - `docs/*`

## H. Key SDK Lite Rules
- Hardware side must stay slim: receive `SignIntentV1`, return `SignResultV1`.
- No RPC routing, DEX quoting, or business policy engine in hardware side.
- A (QR) and B (USB-C) must share one intent/result structure.
- A mode must support fragmented frames and per-frame validation.
- B mode must use session state machine with timeout and `sessionId + intentId` checks.

## I. Multi-Currency Rules (Including Non-Hosted Chains)
- Unified multi-currency requests must explicitly include:
  - `domain + chain + standard + assetId`
- Non-hosted chains must be accessed via `wallet_ext_*`.
- Aggregated portfolio can merge domains but each asset record must preserve domain source.

## J. Core Auto-Upgrade Rules
- Auto-upgrade must pass:
  - `manifest signature -> artifact hash -> compatibility check`
- Default channel is `stable`.
- Major upgrade must be explicitly enabled.
- Failed activation must rollback automatically.
- Offline bundle flow must be supported.

## K. Progress Reporting Rules
- SDK must support progress callbacks for query and transaction.
- Query minimum stages:
  - `start -> request_sent -> response_received -> done/failed`
- Transaction minimum stages:
  - `start -> submitted -> polling -> confirmed/failed`
- Events must include `flowId`.

## L. User Identity and KYC Rules
- Unified user actions are required:
  - register, profile update, password change
- KYC is optional and cannot be a hard requirement.
- `kycMode=none` must remain fully usable.

## M. Local Data Privacy and ZK Rules
- Sensitive local data must be encrypted by default (`aead`).
- Allow `privacy_commitment` and `privacy_zk` by policy.
- Prefer local AOEM FFI for privacy and ZK operations.
- Password change must support local data re-encryption.
- Snapshot export/import must never expose plaintext key material.

## N. UCA Transfer Policy Rules
- `walletTransferByUcaWithLocalSigner(...)` must support policy injection.
- Policy checks happen before signing.
- Minimum policy set:
  - `allowedDomains`
  - `allowedChains`
  - `allowlistTo/denylistTo`
  - `maxAmountPerTxByAsset`
