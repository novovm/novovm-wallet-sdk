# NOVOVM Wallet SDK API Reference (2026-03-17)

## 1. Purpose
- Provide a direct API lookup entry for developers.
- Cover `SDK method`, `RPC method`, `inputs`, `outputs`, and usage notes.
- Source of truth:
  - `packages/sdk-ts/src/client.ts`
  - `packages/sdk-ts/src/types.ts`

## 2. Core Concepts
- `In-process mode (recommended)`: pass `rpcTransport`, SDK calls host runtime directly.
- `Remote mode (optional)`: pass `endpoint`, SDK uses JSON-RPC over network.
- `Local-first capabilities`: with `accountManager/keyManager/localSecurityManager`, related methods prefer local execution.

## 3. Core Client APIs

| SDK method | RPC | Input | Output | Note |
|---|---|---|---|---|
| `new WalletSdkClient(options)` | - | `WalletSdkClientOptions` | `WalletSdkClient` | `endpoint` and `rpcTransport` can co-exist. |
| `setEndpoint(endpoint?)` | - | `string \| undefined` | `void` | Switch remote endpoint. |
| `setRpcTransport(transport?)` | - | `JsonRpcTransport \| undefined` | `void` | Switch to in-process transport. |
| `setExternalRouter(router?)` | - | `ExternalAssetRouter \| undefined` | `void` | Enable local external-chain routing. |
| `setAccountManager(mgr?)` | - | `AccountManager \| undefined` | `void` | Enable local UCA/Persona routing. |
| `setKeyManager(mgr?)` | - | `KeyManager \| undefined` | `void` | Enable local key lifecycle routing. |
| `setLocalSecurityManager(mgr?)` | - | `LocalSecurityManager \| undefined` | `void` | Enable local identity/privacy routing. |
| `setUcaTransferPolicyResolver(resolver?)` | - | `resolver \| undefined` | `void` | Pre-signing policy gate for UCA transfers. |
| `call(method, params?)` | passthrough | `string, unknown` | `Promise<T>` | Silent fast path. |
| `callWithProgress(method, params?, onProgress?)` | passthrough | same as above | `Promise<T>` | Progress-enabled path. |
| `batch(requests)` | batch passthrough | `Array<{method,params?}>` | `Promise<Array<T>>` | JSON-RPC batch. |

## 4. Domain Discovery

| SDK method | RPC | Input | Output |
|---|---|---|---|
| `getSurfaceMap()` | `novovm_getSurfaceMap` | none | `unknown` |
| `getMethodDomain(method)` | `novovm_getMethodDomain` | `{ method }` | `MethodDomain` |

`MethodDomain` values:
- `novovm_mainnet`
- `evm_plugin`
- `unknown`

## 5. EVM Plugin Quick Methods

| SDK method | RPC | Input | Output |
|---|---|---|---|
| `ethChainId()` | `eth_chainId` | `[]` | `string` |
| `ethBlockNumber()` | `eth_blockNumber` | `[]` | `string` |
| `ethGetBalance(address, blockTag?)` | `eth_getBalance` | `[address, blockTag]` | `string` |
| `ethSendRawTransaction(rawTx)` | `eth_sendRawTransaction` | `[rawTx]` | `string` |

## 6. WEB300 Business APIs (DAO / DEX / Dual-Track Price)

| SDK method | RPC | Input | Output |
|---|---|---|---|
| `web3003ListProposals(input?)` | `web3003_listProposals` | `{ status?, limit?, cursor? }` | `DaoProposalSummary[]` |
| `web3003GetProposal(proposalId)` | `web3003_getProposal` | `{ proposal_id }` | `unknown` |
| `web3003CastVote(input)` | `web3003_castVote` | `{ proposalId, voter, vote, weight? }` | `DaoVoteReceipt` |
| `web3009QuoteSwap(input)` | `web3009_quoteSwap` | `{ poolId, tokenIn, tokenOut, amountIn, slippageBps? }` | `DexSwapQuote` |
| `web3009BuildAtomicSwap(input)` | `web3009_buildAtomicSwap` | `{ ... }` | `unknown` |
| `web3009ExecuteAtomicSwap(input)` | `web3009_executeAtomicSwap` | `{ signedIntent, broadcast? }` | `{ txHash?, intentId?, status? }` |
| `getDualTrackPrice(symbolOrPair)` | `novovm_getDualTrackPrice` | `{ symbol_or_pair }` | `DualTrackPrice` |

## 7. Unified Asset and Transfer APIs

| SDK method | RPC | Input | Output |
|---|---|---|---|
| `walletGetPortfolio(input)` | `wallet_getPortfolio` | `{ ucaId?, walletAddress?, includeDomains? }` | `AssetPortfolio` |
| `walletGetAssetBalance(input)` | `wallet_getAssetBalance` | `{ domain, chain, standard, assetId, owner }` | `{ amount, displayAmount? }` |
| `walletBuildAssetTransfer(input)` | `wallet_buildAssetTransfer` | `AssetTransferInput` | `BuiltTransfer` |
| `walletSubmitAssetTransfer(input)` | `wallet_submitAssetTransfer` | `{ domain, chain, signedPayload }` | `TransferSubmitResult` |
| `walletGetAssetTxStatus(input)` | `wallet_getAssetTxStatus` | `{ domain, chain, txHash }` | `{ status, receipt? }` |
| `walletTransferWithSigner(input)` | composed | `{ transfer, signer, ... }` | one-call result |
| `walletTransferWithKeyLiteSigner(input)` | composed | `{ transfer, liteSigner, signerMode?, ... }` | one-call result |
| `walletTransferByUcaWithLocalSigner(input)` | composed | `{ ucaId, domain, chain, standard, assetId, to, amount, password, ... }` | one-call result |
| `walletNovovmTransferByUca(input)` | composed | same as above (`domain` fixed to mainnet) | one-call result |
| `walletEvmTransferByUca(input)` | composed | same as above (`domain` fixed to EVM plugin) | one-call result |

## 8. External-Chain Tooling APIs

| SDK method | RPC | Input | Output |
|---|---|---|---|
| `walletExtGetBalance(input)` | `wallet_ext_getBalance` | `{ connector, chain, assetId, owner, standard?, tokenAddress? }` | `{ amount, raw? }` |
| `walletExtBuildUnsignedTransfer(input)` | `wallet_ext_buildUnsignedTransfer` | `{ connector, chain, assetId, from, to, amount, standard?, tokenAddress? }` | `{ unsignedPayload, signIntentId?, payloadFormat?, raw? }` |
| `walletExtBroadcastSignedTx(input)` | `wallet_ext_broadcastSignedTx` | `{ connector, chain, signedPayload }` | `TransferSubmitResult` |
| `walletExtGetTxStatus(input)` | `wallet_ext_getTxStatus` | `{ connector, chain, txHash }` | `{ status, receipt?, txHash?, raw? }` |
| `walletExtTransferWithSigner(input)` | composed | `{ connector, chain, assetId, from, to, amount, standard?, tokenAddress?, signer, ... }` | one-call result |

### 8.1 BTC Minimal Commands

1. Query BTC balance
```ts
const out = await client.walletExtGetBalance({
  connector: "btc",
  chain: "bitcoin-mainnet",
  assetId: "BTC",
  owner: "bc1..."
});
```

2. Build unsigned BTC transfer
```ts
const built = await client.walletExtBuildUnsignedTransfer({
  connector: "btc",
  chain: "bitcoin-mainnet",
  assetId: "BTC",
  from: "bc1...",
  to: "bc1...",
  amount: "546"
});
```

3. Broadcast signed BTC transaction
```ts
const submit = await client.walletExtBroadcastSignedTx({
  connector: "btc",
  chain: "bitcoin-mainnet",
  signedPayload: "020000..."
});
```

### 8.2 External EVM ERC20 (USDT) Minimal Commands

1. Query USDT balance
```ts
const bal = await client.walletExtGetBalance({
  connector: "evm",
  chain: "1",
  standard: "erc20",
  assetId: "USDT",
  owner: "0x1111111111111111111111111111111111111111"
  // optional: tokenAddress: "0xdAC17F958D2ee523a2206206994597C13D831ec7"
});
```

2. Build unsigned USDT transfer
```ts
const built = await client.walletExtBuildUnsignedTransfer({
  connector: "evm",
  chain: "1",
  standard: "erc20",
  assetId: "USDT",
  from: "0x1111111111111111111111111111111111111111",
  to: "0x2222222222222222222222222222222222222222",
  amount: "1000000" // 1 USDT in 6-decimal base units
  // optional: tokenAddress: "0xdAC17F958D2ee523a2206206994597C13D831ec7"
});
```

## 9. Upgrade APIs

| SDK method | RPC | Input | Output |
|---|---|---|---|
| `sdkGetUpgradePolicy()` | `sdk_getUpgradePolicy` | none | `CoreUpgradePolicy` |
| `sdkSetUpgradePolicy(policy)` | `sdk_setUpgradePolicy` | `CoreUpgradePolicy` | `{ updated: boolean }` |
| `sdkGetCurrentVersions()` | `sdk_getCurrentVersions` | none | `Record<string,string>` |
| `sdkCheckForUpdate(channel?)` | `sdk_checkForUpdate` | `{ channel? }` | `CoreUpdateCheckResult` |
| `sdkApplyUpdate(input)` | `sdk_applyUpdate` | `{ channel?, packageNames?, offlineBundlePath? }` | `{ applied: boolean; rollbackAvailable: boolean }` |

## 10. UCA and Persona APIs

| SDK method | RPC |
|---|---|
| `walletCreateUca` | `wallet_createUca` |
| `walletGetUca` | `wallet_getUca` |
| `walletListUcas` | `wallet_listUcas` |
| `walletUpdateUca` | `wallet_updateUca` |
| `walletDeleteUca` | `wallet_deleteUca` |
| `walletBindPersona` | `wallet_bindPersona` |
| `walletUnbindPersona` | `wallet_unbindPersona` |
| `walletSetDefaultPersona` | `wallet_setDefaultPersona` |
| `walletGetPersona` | `wallet_getPersona` |
| `walletListPersonas` | `wallet_listPersonas` |
| `walletResolveUcaByPersona` | `wallet_resolveUcaByPersona` |

## 11. Key Management APIs

| SDK method | RPC |
|---|---|
| `walletGenerateKey` | `wallet_generateKey` |
| `walletImportKey` | `wallet_importKey` |
| `walletListKeys` | `wallet_listKeys` |
| `walletGetKeyMeta` | `wallet_getKeyMeta` |
| `walletSetDefaultKey` | `wallet_setDefaultKey` |
| `walletDeleteKey` | `wallet_deleteKey` |
| `walletRotateKey` | `wallet_rotateKey` |
| `walletExportKeyBackup` | `wallet_exportKeyBackup` |
| `walletImportKeyBackup` | `wallet_importKeyBackup` |

## 12. User Identity and Local Privacy APIs

Identity:
- `userRegister`, `userGetProfile`, `userUpdateProfile`, `userSetKycPreference`, `userChangePassword`

Local privacy and ZK:
- `sdkGetLocalDataProtectionPolicy`
- `sdkSetLocalDataProtectionPolicy`
- `sdkProtectLocalData`
- `sdkRecoverLocalData`
- `sdkGetLocalDataSeal`
- `sdkGenerateLocalDataZkProof`
- `sdkVerifyLocalDataZkProof`

## 13. Field Rules (Important)

| Field | Allowed values / rules | Example |
|---|---|---|
| `connector` | `evm` / `btc` / `solana` / `ton` / `tron` | `btc` |
| `chain` | non-empty string, connector-specific | `bitcoin-mainnet`, `1`, `solana-mainnet-beta` |
| `assetId` | non-empty string | `BTC`, `ETH`, `USDT` |
| `owner`, `from`, `to` | connector-compatible address format | `bc1...`, `0x...`, `T...` |
| `amount` | string integer in smallest unit | `"546"` |
| `signerMode` | `airgap_qr` / `usb_c` / `local` | `airgap_qr` |
| `domain` | `novovm_mainnet` / `evm_plugin` / `external_chain` | `evm_plugin` |
| `channel` | `stable` / `beta` / `canary` | `stable` |
| `kycMode` | `none` / `basic` / `enhanced` | `none` |
| `proofType` | `bulletproof` / `groth16` / `ringct` | `bulletproof` |

## 14. Common Parameter Errors

| Symptom | Common reason |
|---|---|
| `unsupported external connector` | invalid `connector` value |
| `userId is required in local mode` | local security mode enabled without `userId` |
| `password is required in local mode` | local key/privacy call missing password |
| `signer did not return signedPayload` | custom signer did not return required field |
| `transaction tracking timeout` | `waitForFinal=true` and polling window exhausted |
