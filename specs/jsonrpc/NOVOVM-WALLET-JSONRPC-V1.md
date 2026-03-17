# NOVOVM Wallet JSON-RPC V1

## Transport
- HTTP POST
- Endpoint: `/` (or gateway root endpoint)
- Payload: JSON-RPC 2.0

## Domain Discovery
- `novovm_getSurfaceMap`
  - return host/plugin namespace map
- `novovm_getMethodDomain`
  - input: `method`
  - return: `novovm_mainnet` or `evm_plugin` or `unknown`

## Mainnet Methods
- `getBlock`
- `getTransaction`
- `getReceipt`
- `getBalance`

## WEB30 Mainnet Feature Methods (Wallet-facing)
- WEB3003 DAO:
  - `web3003_listProposals`
  - `web3003_getProposal`
  - `web3003_castVote`
  - `web3003_getVoteReceipt`
- WEB3009 DEX (AMM atomic swap):
  - `web3009_getPoolState`
  - `web3009_quoteSwap`
  - `web3009_buildAtomicSwap`
  - `web3009_executeAtomicSwap`
- Dual-track price display:
  - `novovm_getDualTrackPrice`
  - `novovm_getDualTrackPrices`

## EVM Plugin Compatibility Methods
- Read:
  - `eth_chainId`
  - `net_version`
  - `web3_clientVersion`
  - `eth_blockNumber`
  - `eth_getBlockByNumber`
  - `eth_getBalance`
  - `eth_getCode`
  - `eth_getStorageAt`
  - `eth_call`
  - `eth_estimateGas`
  - `eth_gasPrice`
  - `eth_maxPriorityFeePerGas`
  - `eth_feeHistory`
- Write:
  - `eth_sendRawTransaction`
  - `eth_sendTransaction`
  - `eth_getTransactionCount`

## Wallet Asset Model (Recommended)
- Domain: `novovm_mainnet` | `evm_plugin`
- Chain: examples `novovm-mainnet`, `evm:1`, `evm:11155111`
- Asset standard:
  - mainnet: `web30`, `web3001`, `web3002`
  - evm plugin: `native`, `erc20`, `erc721`, `erc1155`
- Asset id:
  - native symbol (e.g. `SVM`, `ETH`)
  - contract address (for contract assets)

## Unified Multi-Currency Methods (mainnet + plugin + external tool)
- `wallet_getPortfolio`
  - unified portfolio query across:
    - hosted `novovm_mainnet`
    - hosted `evm_plugin`
    - optional `external_chain` connectors
- `wallet_getAssetBalance`
  - unified balance query by `(domain, chain, standard, assetId, owner)`
- `wallet_buildAssetTransfer`
  - build unsigned transfer payload for selected domain/chain
- `wallet_submitAssetTransfer`
  - submit signed payload
- `wallet_getAssetTxStatus`
  - unified tx status by `(domain, chain, txHash)`

## External Chain Tooling Methods (non-hosted chains)
- `wallet_ext_getBalance`
- `wallet_ext_buildUnsignedTransfer`
- `wallet_ext_broadcastSignedTx`

These methods are for chains not hosted inside SuperVM/plugin runtime.
They must not blur host-chain semantics; connector identity must be explicit.

## Core SDK Auto-Upgrade Control Methods
- `sdk_getUpgradePolicy`
- `sdk_setUpgradePolicy`
- `sdk_getCurrentVersions`
- `sdk_checkForUpdate`
- `sdk_applyUpdate`

Related specs:
- `../update/NOVOVM-SDK-UPDATE-MANIFEST-v1.md`
- `../../docs_CN/NOVOVM-WALLET-SDK-CORE-AUTO-UPGRADE-SCHEME-2026-03-17.md`

## Unified User Identity Methods (optional KYC, not mandatory)
- `wallet_userRegister`
- `wallet_userGetProfile`
- `wallet_userUpdateProfile`
- `wallet_userSetKycPreference`
- `wallet_userChangePassword`

Rules:
- KYC is optional and user-controlled.
- `kycMode=none` must be supported as first-class mode.
- Changing password should support re-encryption of local encrypted blobs.

## Local Data Privacy & ZK Protection Methods (SDK local plane)
- `sdk_getLocalDataProtectionPolicy`
- `sdk_setLocalDataProtectionPolicy`
- `sdk_protectLocalData`
- `sdk_recoverLocalData`
- `sdk_getLocalDataSeal`
- `sdk_generateLocalDataZkProof`
- `sdk_verifyLocalDataZkProof`

Recommended policy modes:
- `aead` (default): encrypted local storage.
- `privacy_commitment`: AEAD + commitment/seal.
- `privacy_zk`: AEAD + commitment + ZK proof generation/verification.

## Error Contract
- keep JSON-RPC error structure:
  - `code`
  - `message`
  - `data` (optional)

## Performance Contract
- SDK should support JSON-RPC batch.
- SDK should reuse HTTP connections.
- Raw tx path is preferred for high-throughput write submissions.

## SDK Progress Reporting Contract (Client-side)
- Wallet SDK must provide progress callbacks for query and transaction flows.
- Progress is SDK local observability and does not require extra JSON-RPC protocol changes.

Recommended event fields:
- `flowId`
- `kind`: `query | tx | update`
- `stage`: `start | request_sent | response_received | submitted | polling | confirmed | done | failed`
- `percent`: `0..100`
- `method`
- `timestampMs`
- `message` (optional)
- `data` (optional)

Recommended behavior:
- Query flow emits at least: `start -> request_sent -> response_received -> done/failed`.
- Transaction flow emits at least: `start -> submitted -> polling* -> confirmed/failed`.
- `polling` stage should include status payload for UI rendering.
