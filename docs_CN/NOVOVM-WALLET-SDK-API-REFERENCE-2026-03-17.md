# NOVOVM Wallet SDK API 方法对照手册（2026-03-17）

## 1. 目的
- 给开发者一个可直接查阅的 API 对照入口。
- 按分类提供：`SDK 方法`、`RPC 方法`、`入参`、`回参`、`模式说明`。
- 口径以 `packages/sdk-ts/src/client.ts` 与 `packages/sdk-ts/src/types.ts` 为准。
- 若需要字段级可选值/规则与按方法拆分文档（含请求/成功响应/失败响应模板 + 错误码字典），请直接使用：`docs_CN/API-DICTIONARY/README.md`。

## 2. 先看这三个概念
- `进程内模式（推荐）`：构造 `WalletSdkClient` 时传 `rpcTransport`，SDK 直接调用宿主 runtime，不走 HTTP。
- `远端模式（可选）`：构造时传 `endpoint`，SDK 走 JSON-RPC。
- `本地优先能力`：注入 `accountManager/keyManager/localSecurityManager` 后，对应方法优先本地执行。

## 3. 类型入口（入参/回参定义）
- 核心类型：`packages/sdk-ts/src/types.ts`
- 客户端方法：`packages/sdk-ts/src/client.ts`

---

## 4. API 对照（按分类）

### 4.1 客户端与基础调用

| SDK 方法 | RPC 方法 | 入参 | 回参 | 说明 |
|---|---|---|---|---|
| `new WalletSdkClient(options)` | - | `WalletSdkClientOptions` | `WalletSdkClient` | `endpoint` 与 `rpcTransport` 二选一或并存；可注入本地管理器。 |
| `setEndpoint(endpoint?)` | - | `string \| undefined` | `void` | 切换远端 RPC 地址。 |
| `setRpcTransport(transport?)` | - | `JsonRpcTransport \| undefined` | `void` | 切换为进程内直连通道。 |
| `setExternalRouter(router?)` | - | `ExternalAssetRouter \| undefined` | `void` | 启用外链本地路由。 |
| `setAccountManager(mgr?)` | - | `AccountManager \| undefined` | `void` | 启用 UCA/Persona 本地模式。 |
| `setKeyManager(mgr?)` | - | `KeyManager \| undefined` | `void` | 启用密钥本地模式。 |
| `setLocalSecurityManager(mgr?)` | - | `LocalSecurityManager \| undefined` | `void` | 启用身份/隐私本地模式。 |
| `setUcaTransferPolicyResolver(resolver?)` | - | `resolver \| undefined` | `void` | UCA 转账签名前策略门禁。 |
| `call(method, params?)` | 透传 | `string, unknown` | `Promise<T>` | 静默快路径。 |
| `callWithProgress(method, params?, onProgress?)` | 透传 | 同上 | `Promise<T>` | 查询过程进度事件。 |
| `batch(requests)` | 批量透传 | `Array<{method,params?}>` | `Promise<Array<T>>` | JSON-RPC 批量调用。 |

### 4.2 域探测与通用面

| SDK 方法 | RPC 方法 | 入参 | 回参 | 说明 |
|---|---|---|---|---|
| `getSurfaceMap()` | `novovm_getSurfaceMap` | 无 | `unknown` | 获取当前节点暴露能力面。 |
| `getMethodDomain(method)` | `novovm_getMethodDomain` | `{ method }` | `MethodDomain` | 判定方法属于 `novovm_mainnet/evm_plugin/unknown`。 |

### 4.3 EVM 插件兼容快捷方法

| SDK 方法 | RPC 方法 | 入参 | 回参 |
|---|---|---|---|
| `ethChainId()` | `eth_chainId` | `[]` | `string` |
| `ethBlockNumber()` | `eth_blockNumber` | `[]` | `string` |
| `ethGetBalance(address, blockTag?)` | `eth_getBalance` | `[address, blockTag]` | `string` |
| `ethSendRawTransaction(rawTx)` | `eth_sendRawTransaction` | `[rawTx]` | `string` |

### 4.4 WEB30 业务面（DAO / DEX / 双轨价格）

| SDK 方法 | RPC 方法 | 入参 | 回参 |
|---|---|---|---|
| `web3003ListProposals(input?)` | `web3003_listProposals` | `{ status?, limit?, cursor? }` | `DaoProposalSummary[]` |
| `web3003GetProposal(proposalId)` | `web3003_getProposal` | `{ proposal_id }` | `unknown` |
| `web3003CastVote(input)` | `web3003_castVote` | `{ proposalId, voter, vote, weight? }` | `DaoVoteReceipt` |
| `web3003GetVoteReceipt(proposalId, voter)` | `web3003_getVoteReceipt` | `{ proposal_id, voter }` | `DaoVoteReceipt` |
| `web3009GetPoolState(poolId)` | `web3009_getPoolState` | `{ pool_id }` | `unknown` |
| `web3009QuoteSwap(input)` | `web3009_quoteSwap` | `{ poolId, tokenIn, tokenOut, amountIn, slippageBps? }` | `DexSwapQuote` |
| `web3009BuildAtomicSwap(input)` | `web3009_buildAtomicSwap` | `{ ucaId?, poolId, tokenIn, tokenOut, amountIn, minAmountOut, deadlineUnix }` | `unknown` |
| `web3009ExecuteAtomicSwap(input)` | `web3009_executeAtomicSwap` | `{ signedIntent, broadcast? }` | `{ txHash?, intentId?, status? }` |
| `getDualTrackPrice(symbolOrPair)` | `novovm_getDualTrackPrice` | `{ symbol_or_pair }` | `DualTrackPrice` |
| `getDualTrackPrices(symbolOrPairs)` | `novovm_getDualTrackPrices` | `{ symbols_or_pairs }` | `DualTrackPrice[]` |

### 4.5 统一资产查询与转账（主网 + EVM 插件 + 外链域）

| SDK 方法 | RPC 方法 | 入参 | 回参 | 说明 |
|---|---|---|---|---|
| `walletGetPortfolio(input)` | `wallet_getPortfolio` | `{ ucaId?, walletAddress?, includeDomains? }` | `AssetPortfolio` | 多域资产聚合。 |
| `walletGetAssetBalance(input)` | `wallet_getAssetBalance` | `{ domain, chain, standard, assetId, owner }` | `{ amount, displayAmount? }` | 单资产余额。 |
| `walletBuildAssetTransfer(input)` | `wallet_buildAssetTransfer` | `AssetTransferInput` | `BuiltTransfer` | 构建待签名交易。 |
| `walletSubmitAssetTransfer(input)` | `wallet_submitAssetTransfer` | `{ domain, chain, signedPayload }` | `TransferSubmitResult` | 仅提交。 |
| `walletGetAssetTxStatus(input)` | `wallet_getAssetTxStatus` | `{ domain, chain, txHash }` | `{ status, receipt? }` | 交易状态查询。 |
| `walletSubmitAssetTransferWithProgress(input)` | `wallet_submitAssetTransfer + wallet_getAssetTxStatus` | 提交参数 + 追踪参数 | `{ submit, submitStatusSummary, finalStatus?, finalStatusSummary? }` | 带进度与状态回调。 |
| `walletTransferWithSigner(input)` | 组合调用 | `{ transfer, signer, waitForFinal?, ... }` | `{ built, sign, submit, submitStatusSummary, finalStatus?, finalStatusSummary? }` | 一调用：构建->签名->提交->追踪。 |
| `walletTransferWithKeyLiteSigner(input)` | 组合调用 | `{ transfer, liteSigner, signerMode?, ... }` | 同 `walletTransferWithSigner` | Key SDK Lite 直连一调用。 |
| `walletTransferByUcaWithLocalSigner(input)` | 组合调用 | `{ ucaId, domain, chain, standard, assetId, to, amount, password, ... }` | 同上 | 默认 Persona + 默认 Key 自动执行。 |
| `walletNovovmTransferByUca(input)` | 组合调用 | 同上（`domain` 固定主网） | 同上 | 主网便捷入口。 |
| `walletEvmTransferByUca(input)` | 组合调用 | 同上（`domain` 固定 EVM 插件） | 同上 | EVM 插件便捷入口。 |

### 4.6 外链工具层（external_chain）

| SDK 方法 | RPC 方法 | 入参 | 回参 | 说明 |
|---|---|---|---|---|
| `walletExtGetBalance(input)` | `wallet_ext_getBalance` | `{ connector, chain, assetId, owner, standard?, tokenAddress? }` | `{ amount, raw? }` | 若注入 `externalRouter` 则优先本地。 |
| `walletExtBuildUnsignedTransfer(input)` | `wallet_ext_buildUnsignedTransfer` | `{ connector, chain, assetId, from, to, amount, standard?, tokenAddress? }` | `{ unsignedPayload, signIntentId?, payloadFormat?, raw? }` | 外链构建。 |
| `walletExtBroadcastSignedTx(input)` | `wallet_ext_broadcastSignedTx` | `{ connector, chain, signedPayload }` | `TransferSubmitResult` | 外链广播。 |
| `walletExtGetTxStatus(input)` | `wallet_ext_getTxStatus` | `{ connector, chain, txHash }` | `{ status, receipt?, txHash?, raw? }` | 外链状态。 |
| `walletExtTransferWithSigner(input)` | 组合调用 | `{ connector, chain, assetId, from, to, amount, standard?, tokenAddress?, signer, ... }` | `{ built, sign, submit, finalStatus? }` | 外链一调用流程。 |

#### 4.6.1 BTC 查询/交易最小命令模板

1. 查询 BTC 余额（你问的“哪个命令”）

```ts
const out = await client.walletExtGetBalance({
  connector: "btc",
  chain: "bitcoin-mainnet",
  assetId: "BTC",
  owner: "bc1..." // BTC 地址
});
// out.amount: string（单位 sats）
```

2. 构建 BTC 待签名交易（PSBT）

```ts
const built = await client.walletExtBuildUnsignedTransfer({
  connector: "btc",
  chain: "bitcoin-mainnet",
  assetId: "BTC",
  from: "bc1...", // 用作 changeAddress
  to: "bc1...",
  amount: "546"   // sats
});
// built.unsignedPayload: PSBT 字符串
```

3. 广播已签名 BTC 交易（raw tx hex）

```ts
const submit = await client.walletExtBroadcastSignedTx({
  connector: "btc",
  chain: "bitcoin-mainnet",
  signedPayload: "020000..." // signed raw tx hex
});
// submit.txHash = txid
```

4. 查询 BTC 交易状态

```ts
const status = await client.walletExtGetTxStatus({
  connector: "btc",
  chain: "bitcoin-mainnet",
  txHash: "..."
});
```

#### 4.6.2 EVM ERC20（USDT）最小命令模板

1. 查询 USDT 余额

```ts
const out = await client.walletExtGetBalance({
  connector: "evm",
  chain: "1",
  standard: "erc20",
  assetId: "USDT",
  owner: "0x1111111111111111111111111111111111111111"
  // 可选：tokenAddress: "0xdAC17F958D2ee523a2206206994597C13D831ec7"
});
// out.amount: string（token 最小单位，USDT 为 6 位小数）
```

2. 构建 USDT 待签名交易

```ts
const built = await client.walletExtBuildUnsignedTransfer({
  connector: "evm",
  chain: "1",
  standard: "erc20",
  assetId: "USDT",
  from: "0x1111111111111111111111111111111111111111",
  to: "0x2222222222222222222222222222222222222222",
  amount: "1000000" // 1 USDT（6 位精度）
  // 可选：tokenAddress: "0xdAC17F958D2ee523a2206206994597C13D831ec7"
});
```

### 4.7 核心自动升级

| SDK 方法 | RPC 方法 | 入参 | 回参 |
|---|---|---|---|
| `sdkGetUpgradePolicy()` | `sdk_getUpgradePolicy` | 无 | `CoreUpgradePolicy` |
| `sdkSetUpgradePolicy(policy)` | `sdk_setUpgradePolicy` | `CoreUpgradePolicy` | `{ updated: boolean }` |
| `sdkGetCurrentVersions()` | `sdk_getCurrentVersions` | 无 | `Record<string,string>` |
| `sdkCheckForUpdate(channel?)` | `sdk_checkForUpdate` | `{ channel? }` | `CoreUpdateCheckResult` |
| `sdkApplyUpdate(input)` | `sdk_applyUpdate` | `{ channel?, packageNames?, offlineBundlePath? }` | `{ applied: boolean; rollbackAvailable: boolean }` |
| `sdkPrepareOfflineUpdatePlan(input)` | 本地离线引擎 | `PrepareOfflineUpdatePlanInput` | `PreparedOfflineUpdatePlan` |
| `sdkExecuteOfflineUpdatePlan(plan, hooks)` | 本地离线引擎 | `PreparedOfflineUpdatePlan, UpdateActivationHooks` | `OfflineUpdateExecutionResult` |

### 4.8 UCA / Persona 账户图

| SDK 方法 | RPC 方法 | 入参 | 回参 | 说明 |
|---|---|---|---|---|
| `walletCreateUca(input?)` | `wallet_createUca` | `UcaCreateInput` | `UcaProfile` | 有 `accountManager` 时本地执行。 |
| `walletGetUca(input)` | `wallet_getUca` | `{ ucaId }` | `UcaProfile` | 同上。 |
| `walletListUcas(input?)` | `wallet_listUcas` | `{ cursor?, limit? }` | `UcaProfile[]` | 本地模式支持分页切片。 |
| `walletUpdateUca(input)` | `wallet_updateUca` | `UcaUpdateInput` | `UcaProfile` | - |
| `walletDeleteUca(input)` | `wallet_deleteUca` | `{ ucaId }` | `{ removed, removedPersonaCount? }` | - |
| `walletBindPersona(input)` | `wallet_bindPersona` | `PersonaBindInput` | `PersonaBinding` | - |
| `walletUnbindPersona(input)` | `wallet_unbindPersona` | `PersonaRef` | `{ removed }` | - |
| `walletSetDefaultPersona(input)` | `wallet_setDefaultPersona` | `PersonaRef` | `PersonaBinding` | - |
| `walletGetPersona(input)` | `wallet_getPersona` | `PersonaRef` | `PersonaBinding \| null` | - |
| `walletListPersonas(input?)` | `wallet_listPersonas` | `{ ucaId?, domain?, chainNamespace?, chainId? }` | `PersonaBinding[]` | - |
| `walletResolveUcaByPersona(input)` | `wallet_resolveUcaByPersona` | `PersonaRef` | `UcaProfile \| null` | - |

### 4.9 密钥管理（自动 + 手动 + 备份）

| SDK 方法 | RPC 方法 | 入参 | 回参 | 说明 |
|---|---|---|---|---|
| `walletGenerateKey(input)` | `wallet_generateKey` | `KeyGenerateInput + { password?, policyOverride? }` | `ManagedKeyMeta` | 本地模式必须传 `password`。 |
| `walletImportKey(input)` | `wallet_importKey` | `KeyImportInput + { password?, policyOverride? }` | `ManagedKeyMeta` | 本地模式必须传 `password`。 |
| `walletListKeys(input?)` | `wallet_listKeys` | `KeyQuery` | `ManagedKeyMeta[]` | - |
| `walletGetKeyMeta(input)` | `wallet_getKeyMeta` | `{ keyId }` | `ManagedKeyMeta \| null` | - |
| `walletSetDefaultKey(input)` | `wallet_setDefaultKey` | `{ keyId }` | `ManagedKeyMeta` | - |
| `walletDeleteKey(input)` | `wallet_deleteKey` | `{ keyId }` | `{ removed }` | - |
| `walletRotateKey(input)` | `wallet_rotateKey` | `{ keyId, password?, keepOld?, newLabel?, setDefault?, policyOverride? }` | `{ oldKeyId, newKey }` | 本地模式必须传 `password`。 |
| `walletExportKeyBackup(input)` | `wallet_exportKeyBackup` | `{ keyId, password?, exportPassword? }` | `KeyBackupPackage` | 本地模式必须传 `password` 和 `exportPassword`。 |
| `walletImportKeyBackup(input)` | `wallet_importKeyBackup` | `{ backup, exportPassword?, storePassword?, setDefault?, labelOverride?, policyOverride? }` | `ManagedKeyMeta` | 本地模式必须传 `exportPassword/storePassword`。 |

### 4.10 用户身份（可选 KYC）

| SDK 方法 | RPC 方法 | 入参 | 回参 | 说明 |
|---|---|---|---|---|
| `userRegister(input)` | `wallet_userRegister` | `UserRegisterInput` | `{ userId, ucaId? }` | 有 `localSecurityManager` 时本地执行。 |
| `userGetProfile(input)` | `wallet_userGetProfile` | `{ userId?, ucaId? }` | `UserProfile` | - |
| `userUpdateProfile(input)` | `wallet_userUpdateProfile` | `UserUpdateProfileInput` | `UserProfile` | - |
| `userSetKycPreference(input)` | `wallet_userSetKycPreference` | `{ userId, kycMode, consent? }` | `{ updated, kycMode }` | KYC 非强制。 |
| `userChangePassword(input)` | `wallet_userChangePassword` | `UserChangePasswordInput` | `{ updated }` | - |

### 4.11 本地数据隐私 / ZK

| SDK 方法 | RPC 方法 | 入参 | 回参 | 说明 |
|---|---|---|---|---|
| `sdkGetLocalDataProtectionPolicy(input?)` | `sdk_getLocalDataProtectionPolicy` | `{ userId? }` | `LocalDataProtectionPolicy` | 本地模式必须有 `userId`。 |
| `sdkSetLocalDataProtectionPolicy(input)` | `sdk_setLocalDataProtectionPolicy` | `{ userId?, policy }` | `{ updated }` | 本地模式必须有 `userId`。 |
| `sdkProtectLocalData(input)` | `sdk_protectLocalData` | `{ userId?, password?, dataId, plainText, policyOverride? }` | `LocalDataProtectResult` | 本地模式必须 `userId/password`。 |
| `sdkRecoverLocalData(input)` | `sdk_recoverLocalData` | `{ userId?, password?, dataId, cipherText, nonce, tag? }` | `LocalDataRecoverResult` | 本地模式按 `userId/dataId` 恢复。 |
| `sdkGetLocalDataSeal(input)` | `sdk_getLocalDataSeal` | `{ userId?, dataId }` | `LocalDataSeal` | - |
| `sdkGenerateLocalDataZkProof(input)` | `sdk_generateLocalDataZkProof` | `{ userId?, dataId, challenge, proofType? }` | `ZkProofBundle` | proofType: bulletproof/groth16/ringct。 |
| `sdkVerifyLocalDataZkProof(input)` | `sdk_verifyLocalDataZkProof` | `{ userId?, dataId, challenge, proofBundle }` | `{ valid }` | - |

---

## 5. 字段级规格（入参/回参）

### 5.1 通用枚举与约束

| 名称 | 类型 | 可选值 / 约束 |
|---|---|---|
| `MethodDomain` | `string` | `novovm_mainnet` \| `evm_plugin` \| `unknown` |
| `WalletDomainOrExternal` | `string` | `novovm_mainnet` \| `evm_plugin` \| `external_chain` |
| `AssetStandard` | `string` | `web30` \| `web3001` \| `web3002` \| `native` \| `erc20` \| `erc721` \| `erc1155` |
| `SignerMode` | `string` | `airgap_qr` \| `usb_c` \| `local` |
| `UpgradeChannel` | `string` | `stable` \| `beta` \| `canary` |
| `KycMode` | `string` | `none` \| `basic` \| `enhanced` |
| `LocalDataPrivacyMode` | `string` | `aead` \| `privacy_commitment` \| `privacy_zk` |
| `KeyAlgorithm` | `string` | `secp256k1` \| `ed25519` \| `mldsa` \| `ring` |
| `SecretEncoding` | `string` | `hex` \| `base64` \| `utf8` \| `mnemonic` |

### 5.2 钱包转账核心类型

#### `AssetTransferInput`

| 字段 | 必填 | 类型 | 说明 |
|---|---|---|---|
| `domain` | 是 | `WalletDomainOrExternal` | 目标域 |
| `chain` | 是 | `string` | 链标识（主网可为 `mainnet`，EVM 可为 `1`） |
| `standard` | 是 | `AssetStandard` | 资产标准 |
| `assetId` | 是 | `string` | 资产 ID，如 `NOVO`/`USDT` |
| `from` | 是 | `string` | 发送方地址 |
| `to` | 是 | `string` | 接收方地址 |
| `amount` | 是 | `string` | 最小单位字符串，避免浮点 |
| `memo` | 否 | `string` | 备注 |
| `gasPolicy` | 否 | `object` | EVM 类手续费策略 |

#### `gasPolicy` 子字段

| 字段 | 必填 | 类型 | 说明 |
|---|---|---|---|
| `maxFeePerGas` | 否 | `string` | EIP-1559 max fee |
| `maxPriorityFeePerGas` | 否 | `string` | EIP-1559 priority fee |
| `gasLimit` | 否 | `string` | gas 上限 |

#### `BuiltTransfer`

| 字段 | 类型 | 说明 |
|---|---|---|
| `domain` | `WalletDomainOrExternal` | 交易域 |
| `chain` | `string` | 链 ID/名称 |
| `unsignedPayload` | `string` | 待签名载荷 |
| `signIntentId` | `string?` | 签名意图 ID |

#### `TransferSubmitResult`

| 字段 | 类型 | 说明 |
|---|---|---|
| `txHash` | `string?` | 交易哈希 |
| `status` | `string?` | 原始状态字符串 |
| `domain` | `WalletDomainOrExternal?` | 回传域 |
| `chain` | `string?` | 回传链 |

#### `walletGetAssetTxStatus` 回参

| 字段 | 类型 | 说明 |
|---|---|---|
| `status` | `string` | 原始状态 |
| `receipt` | `unknown?` | 回执原文 |

### 5.3 组合交易方法回参结构

#### `walletTransferWithSigner` / `walletTransferWithKeyLiteSigner` / `wallet*TransferByUca*` 回参

| 字段 | 类型 | 说明 |
|---|---|---|
| `built` | `BuiltTransfer` | 构建结果 |
| `sign` | `TransferSignResult` | 签名结果 |
| `submit` | `TransferSubmitResult` | 提交结果 |
| `submitStatusSummary` | `TxStatusSummary` | 提交阶段状态归一化 |
| `finalStatus` | `{ status: string; receipt?: unknown }?` | 最终轮询状态 |
| `finalStatusSummary` | `TxStatusSummary?` | 最终归一化状态 |

#### `TransferSignResult`

| 字段 | 类型 | 说明 |
|---|---|---|
| `signedPayload` | `string` | 签名后载荷 |
| `signerMode` | `SignerMode?` | 签名模式 |
| `signature` | `string?` | 裸签名（可选） |
| `signMeta` | `Record<string, unknown>?` | 扩展元信息 |

#### `TxStatusSummary`

| 字段 | 类型 | 说明 |
|---|---|---|
| `rawStatus` | `string` | 原始状态 |
| `canonicalStatus` | `CanonicalTxStatus` | 统一状态 |
| `statusLabel` | `string` | 统一状态文案 |
| `receipt` | `unknown?` | 回执 |

### 5.4 资产与余额返回结构

#### `AssetPortfolio`

| 字段 | 类型 | 说明 |
|---|---|---|
| `ucaId` | `string?` | 统一账户 ID |
| `walletAddress` | `string?` | 钱包地址 |
| `balances` | `AssetBalance[]` | 资产列表 |
| `totalUsdValue` | `string?` | 总估值 |
| `asOf` | `string?` | 快照时间 |

#### `AssetBalance`

| 字段 | 类型 | 说明 |
|---|---|---|
| `asset` | `AssetRef` | 资产指针 |
| `amount` | `string` | 最小单位 |
| `displayAmount` | `string?` | 展示单位 |
| `decimals` | `number?` | 精度 |
| `symbol` | `string?` | 符号 |
| `usdValue` | `string?` | 美元估值 |

#### `AssetRef`

| 字段 | 类型 |
|---|---|
| `domain` | `WalletDomainOrExternal` |
| `chain` | `string` |
| `standard` | `AssetStandard` |
| `assetId` | `string` |

### 5.5 UCA / Persona 类型

#### `UcaProfile`

| 字段 | 类型 |
|---|---|
| `ucaId` | `string` |
| `displayName` | `string?` |
| `locale` | `string?` |
| `tags` | `string[]?` |
| `metadata` | `Record<string, unknown>?` |
| `createdAt` | `string` |
| `updatedAt` | `string` |

#### `PersonaBinding`

| 字段 | 类型 | 说明 |
|---|---|---|
| `personaId` | `string` | Persona 唯一标识 |
| `ucaId` | `string` | 所属 UCA |
| `domain` | `WalletDomainOrExternal` | 目标域 |
| `chainNamespace` | `string` | 链命名空间 |
| `chainId` | `string` | 链 ID |
| `address` | `string` | 地址 |
| `keyProfile` | `PersonaKeyProfile` | `classic/privacy/pq/hybrid` |
| `label` | `string?` | 标签 |
| `isDefault` | `boolean` | 是否默认 |
| `extra` | `Record<string, unknown>?` | 扩展字段 |
| `createdAt` | `string` | 创建时间 |
| `updatedAt` | `string` | 更新时间 |

### 5.6 Key 管理类型

#### `ManagedKeyMeta`

| 字段 | 类型 |
|---|---|
| `keyId` | `string` |
| `ucaId` | `string?` |
| `domain` | `WalletDomainOrExternal?` |
| `chainNamespace` | `string` |
| `chainId` | `string` |
| `algorithm` | `KeyAlgorithm` |
| `keyProfile` | `PersonaKeyProfile` |
| `origin` | `KeyOrigin` |
| `storageMode` | `KeyStorageMode` |
| `label` | `string?` |
| `tags` | `string[]?` |
| `isDefault` | `boolean` |
| `publicHint` | `string?` |
| `addressHint` | `string?` |
| `extra` | `Record<string, unknown>?` |
| `createdAt` | `string` |
| `updatedAt` | `string` |

#### `KeyBackupPackage`

| 字段 | 类型 | 说明 |
|---|---|---|
| `version` | `"v1"` | 版本 |
| `exportedAt` | `string` | 导出时间 |
| `keyMeta` | `ManagedKeyMeta` | 密钥元数据 |
| `cipherText` | `string` | 密文 |
| `nonce` | `string` | 随机数 |
| `saltB64` | `string` | KDF 盐 |

### 5.7 用户身份与 KYC 类型

#### `UserRegisterInput`

| 字段 | 必填 | 类型 |
|---|---|---|
| `password` | 是 | `string` |
| `ucaId` | 否 | `string` |
| `username` | 否 | `string` |
| `displayName` | 否 | `string` |
| `email` | 否 | `string` |
| `phone` | 否 | `string` |
| `locale` | 否 | `string` |
| `kycMode` | 否 | `KycMode` |

#### `UserProfile`

| 字段 | 类型 |
|---|---|
| `userId` | `string` |
| `ucaId` | `string?` |
| `username` | `string?` |
| `displayName` | `string?` |
| `email` | `string?` |
| `phone` | `string?` |
| `avatarUrl` | `string?` |
| `locale` | `string?` |
| `kycMode` | `KycMode` |
| `kycStatus` | `"none" \| "pending" \| "verified" \| "rejected"?` |
| `updatedAt` | `string?` |

### 5.8 本地隐私 / ZK 类型

#### `LocalDataProtectionPolicy`

| 字段 | 类型 | 说明 |
|---|---|---|
| `mode` | `LocalDataPrivacyMode` | `aead/privacy_commitment/privacy_zk` |
| `kdf.algorithm` | `"argon2id" \| "scrypt"` | KDF 算法 |
| `kdf.memoryKb` | `number?` | 可选 |
| `kdf.timeCost` | `number?` | 可选 |
| `kdf.parallelism` | `number?` | 可选 |
| `deviceBinding` | `boolean?` | 设备绑定 |
| `aoemPreferred` | `boolean?` | AOEM 优先 |
| `zkProofType` | `"none" \| "bulletproof" \| "groth16" \| "ringct"?` | 证明类型 |

#### `LocalDataProtectResult`

| 字段 | 类型 |
|---|---|
| `dataId` | `string` |
| `cipherText` | `string` |
| `nonce` | `string` |
| `tag` | `string?` |
| `seal` | `LocalDataSeal?` |

#### `LocalDataSeal`

| 字段 | 类型 |
|---|---|
| `dataId` | `string` |
| `commitment` | `string?` |
| `cipherHash` | `string` |
| `policyVersion` | `string?` |

#### `ZkProofBundle`

| 字段 | 类型 |
|---|---|
| `proofType` | `string` |
| `proof` | `string` |
| `publicInputsHash` | `string?` |

### 5.9 进度与状态事件类型

#### `ProgressEvent`

| 字段 | 类型 | 说明 |
|---|---|---|
| `flowId` | `string` | 流水 ID |
| `kind` | `"query" \| "tx" \| "update"` | 事件类别 |
| `stage` | `"start" \| "request_sent" \| "response_received" \| "submitted" \| "polling" \| "confirmed" \| "done" \| "failed"` | 事件阶段 |
| `percent` | `number` | 进度 0-100 |
| `method` | `string?` | 当前方法 |
| `message` | `string?` | 描述 |
| `timestampMs` | `number` | 时间戳 |
| `data` | `unknown?` | 附加数据 |

#### `TxStatusUpdate`

| 字段 | 类型 |
|---|---|
| `flowId` | `string` |
| `domain` | `"novovm_mainnet" \| "evm_plugin" \| "external_chain"` |
| `chain` | `string` |
| `txHash` | `string` |
| `rawStatus` | `string` |
| `canonicalStatus` | `CanonicalTxStatus` |
| `statusLabel` | `string` |
| `receipt` | `unknown?` |
| `timestampMs` | `number` |

## 6. 方法级补充说明（你提到“很多回参不清楚”的部分）

### 6.1 返回 `unknown` 的方法
- 当前 SDK 不强约束 payload 结构，原样透传：
  - `getSurfaceMap`
  - `web3003GetProposal`
  - `web3009GetPoolState`
  - `web3009BuildAtomicSwap`
- 开发建议：
  - 先用 `const x = await ... as Record<string, unknown>` 接收；
  - 再在业务侧做 schema 校验（Zod/TypeBox/自定义校验）。

### 6.2 `walletSubmitAssetTransferWithProgress` 的完整回参

```ts
{
  submit: TransferSubmitResult,
  submitStatusSummary: {
    rawStatus: string,
    canonicalStatus: CanonicalTxStatus,
    statusLabel: string,
    receipt?: unknown
  },
  finalStatus?: { status: string; receipt?: unknown },
  finalStatusSummary?: {
    rawStatus: string,
    canonicalStatus: CanonicalTxStatus,
    statusLabel: string,
    receipt?: unknown
  }
}
```

### 6.3 `walletExtTransferWithSigner` 的完整回参

```ts
{
  built: {
    unsignedPayload: string,
    signIntentId?: string,
    payloadFormat?: string,
    raw?: unknown
  },
  sign: TransferSignResult,
  submit: TransferSubmitResult,
  finalStatus?: {
    status: string,
    receipt?: unknown,
    txHash?: string,
    raw?: unknown
  }
}
```

## 7. 最小使用路径建议
- 第一步：`getSurfaceMap + getMethodDomain` 先探测能力域。
- 第二步：根据域走方法：
  - 主网/EVM 插件：`walletTransferWithSigner` 或 UCA 一调用系列。
  - 外链：`walletExt*` 系列或 `walletExtTransferWithSigner`。
- 第三步：UI 场景启用 `onProgress/onStatus`，纯性能场景走 `call(...)`。

## 8. 备注
- 本文与代码同步口径来源：
  - `packages/sdk-ts/src/client.ts`
  - `packages/sdk-ts/src/types.ts`
- 协议级完整规范继续参考：
  - `docs_CN/NOVOVM-WALLET-SDK-DEVELOPER-HANDBOOK-2026-03-17.md`
  - `docs_CN/NOVOVM-WALLET-SDK-MULTI-CURRENCY-EXTERNAL-TOOLING-2026-03-17.md`
  - `specs/` 下对应规范。

## 9. 方法级参数使用规则（可直接按表开发）

### 9.1 通用字段规则字典（你提到的 connector 等）

| 字段 | 规则 | 示例 |
|---|---|---|
| `connector` | 必填；仅可填：`evm`/`btc`/`solana`/`ton`/`tron`。 | `btc` |
| `chain` | 必填；非空字符串。建议按 connector 命名：EVM=`1`/`11155111`，BTC=`bitcoin-mainnet`/`bitcoin-testnet`，Solana=`solana-mainnet-beta`，TON=`ton-mainnet`，TRON=`tron-mainnet`。 | `bitcoin-mainnet` |
| `assetId` | 必填；非空字符串。建议使用链上常用 ticker 或合约 ID。 | `BTC` / `USDT` |
| `owner` | 必填；地址字符串。格式随 connector：EVM `0x...`，BTC `bc1.../1.../3...`，Solana base58，TON `EQ...`，TRON `T...`。 | `bc1q...` |
| `from` / `to` | 必填；地址规则同 `owner`。 | `bc1q...` |
| `amount` | 必填；字符串，建议传“最小单位整数串”。 | BTC `546`(sats), ETH `1000000000000000`(wei) |
| `cursor` | 可选；分页偏移字符串，默认 `0`。 | `"0"` |
| `limit` | 可选；正整数，默认由实现决定。 | `20` |
| `waitForFinal` | 可选；`boolean`，默认 `false`。 | `true` |
| `pollIntervalMs` | 可选；轮询间隔毫秒。默认 `1500`。 | `1500` |
| `maxPolls` | 可选；最大轮询次数。默认 `40`。 | `40` |

### 9.2 外链接口参数规则（walletExt*）

#### `walletExtGetBalance`

| 字段 | 必填 | 类型 | 规则 |
|---|---|---|---|
| `connector` | 是 | `string` | 仅 `evm/btc/solana/ton/tron` |
| `chain` | 是 | `string` | 见 9.1 推荐值 |
| `assetId` | 是 | `string` | 如 `BTC`、`ETH`、`SOL` |
| `owner` | 是 | `string` | 地址格式匹配 connector |

#### `walletExtBuildUnsignedTransfer`

| 字段 | 必填 | 类型 | 规则 |
|---|---|---|---|
| `connector` | 是 | `string` | 仅 `evm/btc/solana/ton/tron` |
| `chain` | 是 | `string` | 见 9.1 |
| `assetId` | 是 | `string` | 资产标识 |
| `from` | 是 | `string` | 发送地址。BTC 场景用于 changeAddress。 |
| `to` | 是 | `string` | 接收地址 |
| `amount` | 是 | `string` | 最小单位整数串 |

返回 `unsignedPayload` 规则：
- `evm`：`evm_unsigned_tx_json_v1`（JSON）
- `btc`：`btc_psbt_v1`（PSBT 字符串）
- `solana`：`solana_unsigned_tx_json_v1`
- `ton`：`ton_unsigned_transfer_json_v1`
- `tron`：`tron_unsigned_tx_json_v1`

#### `walletExtBroadcastSignedTx`

| 字段 | 必填 | 类型 | 规则 |
|---|---|---|---|
| `connector` | 是 | `string` | 仅 `evm/btc/solana/ton/tron` |
| `chain` | 是 | `string` | 见 9.1 |
| `signedPayload` | 是 | `string` | 与 connector 对应：EVM/TON/TRON 常为 hex 或 JSON，BTC 必须 signed raw tx hex |

#### `walletExtGetTxStatus`

| 字段 | 必填 | 类型 | 规则 |
|---|---|---|---|
| `connector` | 是 | `string` | 仅 `evm/btc/solana/ton/tron` |
| `chain` | 是 | `string` | 见 9.1 |
| `txHash` | 是 | `string` | 交易哈希/签名 ID |

### 9.3 主网/EVM 统一转账参数规则（walletTransfer*）

#### `walletTransferWithSigner`

| 字段 | 必填 | 类型 | 规则 |
|---|---|---|---|
| `transfer` | 是 | `AssetTransferInput` | 必须完整含 `domain/chain/standard/assetId/from/to/amount` |
| `signer` | 是 | `TransferIntentSigner` | 需实现 `signTransfer()`，并返回 `signedPayload` |
| `waitForFinal` | 否 | `boolean` | 默认 `false` |
| `pollIntervalMs` | 否 | `number` | 默认 `1500` |
| `maxPolls` | 否 | `number` | 默认 `40` |
| `onProgress` | 否 | `ProgressHandler` | UI 场景使用 |
| `onStatus` | 否 | `TxStatusHandler` | 状态流使用 |

#### `walletTransferWithKeyLiteSigner`

| 字段 | 必填 | 类型 | 规则 |
|---|---|---|---|
| `transfer` | 是 | `AssetTransferInput` | 同上 |
| `liteSigner` | 是 | `KeyLiteModeSigner` | 需实现 `signIntent()` |
| `signerMode` | 否 | `KeyLiteMode` | `airgap_qr` / `usb_c` / `local` |
| 其余字段 | 否 | 同 `walletTransferWithSigner` | 同上 |

#### `walletTransferByUcaWithLocalSigner`

| 字段 | 必填 | 类型 | 规则 |
|---|---|---|---|
| `ucaId` | 是 | `string` | 必须存在且绑定了对应域 Persona |
| `domain` | 是 | `"novovm_mainnet" \| "evm_plugin"` | 只允许这两个 |
| `chain` | 是 | `string` | 主网建议 `mainnet`，EVM 建议 `1` |
| `standard` | 是 | `string` | 例如 `native` / `erc20` |
| `assetId` | 是 | `string` | 资产 ID |
| `to` | 是 | `string` | 接收地址 |
| `amount` | 是 | `string` | 最小单位整数串 |
| `password` | 是 | `string` | 本地签名解锁密码 |
| `keyId` | 否 | `string` | 指定 key；不填则默认 key |
| `gasPolicy` | 否 | `object` | EVM 手续费参数 |
| `memo` | 否 | `string` | 备注 |

### 9.4 EVM 快捷参数规则

| 方法 | 参数 | 规则 |
|---|---|---|
| `ethGetBalance(address, blockTag?)` | `address` | `0x` 开头 20 字节地址 |
| `ethGetBalance(address, blockTag?)` | `blockTag` | `latest`(默认) / `earliest` / `pending` / 具体块号 hex |
| `ethSendRawTransaction(rawTx)` | `rawTx` | `0x` 开头已签名原始交易 |

### 9.5 DAO/DEX 参数规则

| 方法 | 字段 | 规则 |
|---|---|---|
| `web3003ListProposals` | `status` | 可选字符串；建议后端支持枚举如 `open/closed/pending` |
| `web3003ListProposals` | `limit` | 正整数 |
| `web3003CastVote` | `vote` | 建议 `for/against/abstain` |
| `web3009QuoteSwap` | `slippageBps` | 基点，`1 bps = 0.01%` |
| `web3009BuildAtomicSwap` | `deadlineUnix` | Unix 秒时间戳 |

### 9.6 UCA / Persona 参数规则

| 字段 | 规则 |
|---|---|
| `ucaId` | 非空；建议 `uca_` 前缀；在 `AccountManager` 中唯一 |
| `domain` | `novovm_mainnet` / `evm_plugin` / `external_chain` |
| `chainNamespace` | 可选；不填会按 domain 推断默认命名空间 |
| `chainId` | 必填，非空 |
| `address` | 必填，按 domain + chainNamespace 归一化 |
| `setDefault` | 可选；`true` 时设为同 scope 默认 Persona |

### 9.7 Key 管理参数规则

| 字段 | 规则 |
|---|---|
| `algorithm` | `secp256k1/ed25519/mldsa/ring` |
| `storageMode` | `device_local/hardware_key` |
| `secretEncoding` | `hex/base64/utf8/mnemonic` |
| `password` | 本地模式下 `generate/import/rotate/export` 必填 |
| `exportPassword` | 导出备份时必填（本地模式） |
| `storePassword` | 导入备份时必填（本地模式） |
| `policyOverride` | 可选；覆盖默认本地数据保护策略 |

### 9.8 用户与隐私参数规则

| 字段 | 规则 |
|---|---|
| `UserRegisterInput.password` | 至少 8 位（本地实现硬约束） |
| `kycMode` | `none/basic/enhanced` |
| `userSetKycPreference.consent` | 可选；当前本地实现不强制校验 |
| `sdkProtectLocalData.userId/password` | 本地模式必须同时提供 |
| `sdkRecoverLocalData.userId/password` | 本地模式必须同时提供 |
| `proofType` | `bulletproof/groth16/ringct` |

### 9.9 升级参数规则

| 字段 | 规则 |
|---|---|
| `channel` | `stable/beta/canary` |
| `packageNames` | 可选包名列表；不填表示按策略默认升级集 |
| `offlineBundlePath` | 本地离线路径；开启离线包场景时必须存在 |

## 10. 开发者最常见报错与原因（参数相关）

| 报错/现象 | 常见原因 |
|---|---|
| `unsupported external connector` | `connector` 不是 `evm/btc/solana/ton/tron` |
| `userId is required in local mode` | 已启用 `LocalSecurityManager` 但缺少 `userId` |
| `password is required in local mode` | 本地密钥/隐私方法缺少密码 |
| `signer did not return signedPayload` | 自定义 signer 未返回 `signedPayload` |
| `transaction tracking timeout` | `waitForFinal=true` 但轮询未在 `maxPolls` 内完成 |
