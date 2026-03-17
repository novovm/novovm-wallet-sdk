# NOVOVM Wallet SDK Multi-Currency and External Tooling Plan (2026-03-17)

## 1. Goal
- A single SDK supports:
  - `[NOVOVM-MAINNET]` hosted mainnet assets
  - `[EVM-PLUGIN]` hosted plugin assets (`native/ERC20/ERC721/ERC1155`)
  - `external_chain` assets on non-hosted chains through tooling connectors
- Keep UCA/Persona unified view without mixing chain-domain semantics.

## 2. Three-Layer Model
1. Hosted layer:
   - directly served by SuperVM and hosted plugins
2. External tooling layer:
   - connector-based RPC access to external chains
3. Unified asset facade:
   - one SDK API surface for DApps

## 3. Unified APIs
- Read:
  - `wallet_getPortfolio`
  - `wallet_getAssetBalance`
- Transfer:
  - `wallet_buildAssetTransfer`
  - `wallet_submitAssetTransfer`
  - `wallet_getAssetTxStatus`
- External tooling:
  - `wallet_ext_getBalance`
  - `wallet_ext_buildUnsignedTransfer`
  - `wallet_ext_broadcastSignedTx`
  - `wallet_ext_getTxStatus`

## 4. Domain Constraints
- Every asset and transfer request must include:
  - `domain`
  - `chain`
  - `standard`
  - `assetId`
- `wallet_ext_*` results must preserve connector identity.
- Never disguise external-chain results as hosted mainnet or hosted EVM plugin.

## 5. Signing Boundary
- Signing follows unified `SignIntentV1` flow (A/B/C).
- SDK builds and routes transactions; external tooling layer is not a business-policy engine.

## 6. Recommended Delivery Order
1. Finish unified read facade.
2. Finish hosted mainnet + hosted EVM write-path abstraction.
3. Finish at least one external connector full read/write loop.
