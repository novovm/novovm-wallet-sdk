# NOVOVM Wallet SDK Migration Ledger (2026-03-16)

## Overall Progress
- Project skeleton: `Done`
- JSON-RPC V1 specs: `Done`
- TS SDK V1 MVP: `Done`
- Rust SDK V1 MVP: `Done`
- TS/Rust examples: `Done`
- Architecture and function matrix: `Done`
- Core auto-upgrade scheme: `Done`
- Multi-currency unified APIs: `Done`
- Query/tx progress reporting interfaces: `Done`
- Unified user identity + optional KYC interfaces: `Done`
- Local data privacy/ZK interfaces: `Done`
- AOEM FFI Lite dynamic library and packaging: `Done`

## Work Package Status (Production View)

| Work package | Status | Summary |
|---|---|---|
| WP-01 Domain and contract boundaries | Done | `novovm_getSurfaceMap` and `novovm_getMethodDomain` integrated in SDK. |
| WP-02 UCA + Persona account graph | Done | Local account manager and client local-first routing are complete. |
| WP-03 Key lifecycle (auto + manual) | Done | Local key manager, backup/import/export, and local-first routing complete. |
| WP-04 AOEM cryptography wiring | Done | AOEM-first prove/verify routing in TS and Rust complete. |
| WP-05 A/B/C signer modes | Done | Router, QR fragments, USB sessions, bridges, and one-call integration complete. |
| WP-06 Mainnet transfer flow | Done | UCA one-call mainnet transfer path complete. |
| WP-07 EVM plugin transfer flow | Done | UCA one-call EVM transfer path complete. |
| WP-08 Production resilience and silent fast path | Done | Retry + circuit-breaker, silent default hot path complete. |
| WP-09 Key SDK Lite hardware signing | Done | Protocol + routing + bridge + examples complete. |
| WP-10 AOEM FFI Lite and multi-platform packaging | Done | cdylib exports, scripts, probe, and runbook complete. |
| WP-11 Multi-currency asset plane + external connectors | Done | `wallet_*` and `wallet_ext_*` with EVM/BTC/Solana/TON/TRON connectors complete. |
| WP-12 Core SDK auto-upgrade | Done | TS/Rust offline update plan + execute + rollback hooks complete. |
| WP-13 Query/tx progress and status model | Done | Progress/state mapping and callback APIs complete in TS/Rust. |
| WP-14 Unified user identity and optional KYC | Done | TS/Rust local-first identity APIs complete. |
| WP-15 Local data privacy and ZK | Done | Policy, protect/recover/seal/proof/verify APIs complete. |

## Notes
- Detailed Chinese work-log history remains in:
  - `docs_CN/NOVOVM-WALLET-SDK-MIGRATION-LEDGER-2026-03-16.md`
- This English ledger is the public release summary for external developers.
