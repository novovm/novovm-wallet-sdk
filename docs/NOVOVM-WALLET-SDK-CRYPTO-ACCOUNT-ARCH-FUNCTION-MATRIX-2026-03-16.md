# NOVOVM Wallet SDK Evaluation, Architecture, Function Matrix, and Plan (2026-03-16)

## 0. Executive Summary
- SDK positioning remains unchanged:
  - `[NOVOVM-MAINNET]` is primary domain
  - `[EVM-PLUGIN]` is compatibility plugin domain
- Cryptography baseline is `AOEM FFI first` with local fallback where needed.
- Unified account model is `UCA -> Persona`.
- A/B/C signing modes are all supported, with A + B recommended.
- Hard requirement:
  - signing/encryption/proof should run local-offline by default.
  - network is for query/broadcast/status only.

## 1. Current Assessment
- AOEM already provides strong capability coverage:
  - PQ (MLDSA), privacy signing, ZK, KMS/HSM, common chain verification.
- Practical wallet gap:
  - ecosystem-friendly `secp256k1/ed25519` keygen/sign needs stable integration shape.
- Conclusion:
  - layer AOEM-native and SDK-compatibility capabilities, then progressively close gaps by AOEM symbols.

## 2. Target Architecture
1. Domain Router
2. Unified Account Graph (`UCA` and Persona mapping)
3. Crypto Provider (`AoemProvider` + `SoftwareProvider`)
4. Sign Transport (A/B/C)
5. Policy and Risk Layer

Account invariants:
- `1 UCA -> N Persona`
- `1 Persona -> 1 UCA`

Key profiles:
- `classic`
- `privacy`
- `pq`
- `hybrid`

## 3. ZK, Privacy, and PQ Positioning
- Mainnet:
  - default `classic`, optional `privacy/pq/hybrid`.
- EVM plugin:
  - external semantics remain EVM-compatible.
  - internal performance can use AOEM parallel verification.
- SDK must expose capability profile for deterministic DApp decisions.

## 4. Key Generation and Storage
- Auto mode:
  - mnemonic and deterministic derivation for compatibility ecosystems.
- Manual mode:
  - import private key/mnemonic/hardware public key.
- Local security:
  - no plaintext key storage
  - AEAD encrypted key blob
  - hardware-backed secure storage where available

## 5. A/B/C Signing Design
- A mode:
  - air-gap QR request and QR signature return.
- B mode:
  - USB-C direct session.
- C mode:
  - local secure enclave/keystore path.

Unified protocol:
- `SignIntentV1`
- `SignResultV1`

## 6. V1 Functional Modules
- `account_manager`
- `key_manager`
- `crypto_provider`
- `signer_router`
- `tx_builder`
- `policy_engine`

## 7. Function Matrix

| Capability | Mainnet | EVM Plugin | A | B | C | Notes |
|---|---|---|---|---|---|---|
| UCA root identity | required | required | yes | yes | yes | UCA is root control plane |
| Persona mapping | required | required | yes | yes | yes | enforce uniqueness |
| secp256k1 keygen/sign | required | required | yes | yes | yes | compatibility-critical |
| ed25519 keygen/sign | recommended | optional | yes | yes | yes | mainnet-native scenarios |
| MLDSA keygen/sign | optional | optional | yes | yes | yes | AOEM-native |
| privacy signing | optional | optional | yes | yes | yes | AOEM-native |
| ZK prove/verify | optional | optional | yes | yes | yes | AOEM-native |
| KMS/HSM signing | recommended | recommended | optional | optional | optional | high-value accounts |
| domain discovery | required | required | n/a | n/a | n/a | prevent cross-domain confusion |
| unified multi-currency APIs | required | required | yes | yes | yes | includes `wallet_ext_*` |
| transfer policy templates | recommended | recommended | yes | yes | yes | limits + allowlist + domain/chain |
| optional KYC | optional | optional | yes | yes | yes | default `none` |

## 8. Delivery Plan
- P0:
  - freeze `SignIntentV1` and signer routing baseline.
- P1:
  - usable account and key manager.
- P2:
  - policy and production hardening.
- P3:
  - deeper AOEM symbol integration.
- P4:
  - multi-platform binary packaging.
- P5:
  - robust update channel and rollback automation.
