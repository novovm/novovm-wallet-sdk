# NOVOVM Wallet SDK User Identity and Local Privacy Protection (2026-03-17)

## 1. Goal
- Provide unified user capabilities:
  - registration
  - profile update
  - optional KYC (not mandatory)
  - password change
- Provide local data protection:
  - encryption by default
  - optional privacy commitment
  - optional ZK proof

## 2. Identity Boundary
- User identity layer does not replace on-chain account model.
- It serves wallet product UX.
- `UCA` can be bound with user profile while keeping chain-domain semantics independent.
- `kycMode=none` must remain the default fully-usable path.

## 3. Unified User Methods
- `wallet_userRegister`
- `wallet_userGetProfile`
- `wallet_userUpdateProfile`
- `wallet_userSetKycPreference`
- `wallet_userChangePassword`

## 4. Local Data Protection Modes
1. `aead` (default)
   - local encrypted storage
2. `privacy_commitment`
   - AEAD plus commitment/seal for integrity-proof scenarios
3. `privacy_zk`
   - AEAD plus commitment plus local ZK proof (AOEM preferred)

## 5. Local Privacy Methods
- `sdk_getLocalDataProtectionPolicy`
- `sdk_setLocalDataProtectionPolicy`
- `sdk_protectLocalData`
- `sdk_recoverLocalData`
- `sdk_getLocalDataSeal`
- `sdk_generateLocalDataZkProof`
- `sdk_verifyLocalDataZkProof`

## 6. Recommended Password-Change Flow
1. verify old password
2. switch to new password KDF parameters
3. re-encrypt local key and sensitive data
4. update local seal/commitment
5. write audit event without sensitive data

## 7. Security Rules
- Never persist private key or mnemonic in plaintext.
- Never log key material, plaintext payload, or raw password.
- SDK should remain offline-capable by default.
- Privacy and ZK should prefer local AOEM FFI.

## 8. Current MVP Code Paths
- TS:
  - `packages/sdk-ts/src/local_security.ts`
- Rust:
  - `crates/sdk-rust/src/local_security.rs`

Implemented:
- register/profile/KYC preference/password-change
- local AEAD/commitment/privacy-zk(stub or AOEM path)
- local snapshot import/export and persistence helpers
