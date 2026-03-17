# FIELD-DICTIONARY

## 1. 通用枚举

| 字段 | 可选值 / 规则 |
|---|---|
| `connector` | `evm` \| `btc` \| `solana` \| `ton` \| `tron` |
| `domain` | `novovm_mainnet` \| `evm_plugin` \| `external_chain` |
| `standard` | `web30` \| `web3001` \| `web3002` \| `native` \| `erc20` \| `erc721` \| `erc1155` |
| `signerMode` | `airgap_qr` \| `usb_c` \| `local` |
| `channel` | `stable` \| `beta` \| `canary` |
| `kycMode` | `none` \| `basic` \| `enhanced` |
| `proofType` | `bulletproof` \| `groth16` \| `ringct`（部分接口支持 `none`） |

## 2. 链与资产标识

| 字段 | 规则 |
|---|---|
| `chain` | 链标识字符串，示例：`mainnet`、`1`、`bitcoin-mainnet`、`solana-mainnet-beta` |
| `chainId` | 链 ID 字符串，示例：`1`、`11155111`、`bitcoin-mainnet` |
| `chainNamespace` | 链命名空间，示例：`evm`、`btc`、`solana`、`ton`、`tron` |
| `assetId` | 资产标识，示例：`NOVO`、`USDT`、`BTC` |
| `tokenAddress` | ERC20 场景可选；EVM 合约地址（`0x...`） |
| `standard` | 资产标准，见上方通用枚举 |
| `address` | 通用地址字符串 |
| `owner` | 资产所有者地址 |
| `from` | 发送方地址，必须与签名账户一致 |
| `to` | 接收方地址 |
| `walletAddress` | 钱包地址（聚合查询场景） |
| `ucaId` | 统一账户 ID |
| `userId` | 用户 ID |

## 3. 交易与签名字段

| 字段 | 规则 |
|---|---|
| `amount` | 字符串，使用最小单位（Wei / sats / lamports 等） |
| `amountIn` | 输入数量（最小单位） |
| `minAmountOut` | 最小可接受输出数量（最小单位） |
| `slippageBps` | 滑点基点，`100 = 1%` |
| `deadlineUnix` | Unix 秒时间戳 |
| `unsignedPayload` | 待签名载荷 |
| `signedPayload` | 已签名载荷；EVM 常为 raw tx，BTC 常为 raw tx hex |
| `payloadFormat` | 典型值：`evm_rlp`、`btc_psbt`、`solana_message`、`ton_boc`、`tron_raw` |
| `signIntentId` | 签名意图 ID，用于关联与防重放 |
| `signedIntent` | 已签名交易意图对象或编码串 |
| `txHash` | 交易哈希 |
| `status` | 原始状态文本（submitted/pending/confirmed/failed 等） |
| `receipt` | 链回执对象（结构依链而异） |
| `raw` | 连接器原始响应（透传） |
| `rawTx` | 原始交易 hex |
| `transfer` | 转账输入对象，结构见对应方法“关联类型字段” |
| `built` | 构建结果对象 |
| `sign` | 签名结果对象 |
| `submit` | 提交结果对象 |
| `submitStatusSummary` | 提交阶段状态摘要 |
| `finalStatus` | 最终状态原文结果 |
| `finalStatusSummary` | 最终阶段状态摘要 |
| `broadcast` | 是否广播，布尔值 |

## 4. DAO / DEX / 价格字段

| 字段 | 规则 |
|---|---|
| `proposalId` | 提案 ID（camelCase） |
| `proposal_id` | 提案 ID（snake_case） |
| `voter` | 投票人地址/标识 |
| `vote` | `for` / `against` / `abstain` |
| `weight` | 投票权重（数字或数字字符串） |
| `poolId` | 资金池 ID（camelCase） |
| `pool_id` | 资金池 ID（snake_case） |
| `tokenIn` | 输入资产 ID |
| `tokenOut` | 输出资产 ID |
| `symbolOrPair` | 单个符号/交易对，如 `BTC/USDT` |
| `symbol_or_pair` | snake_case 版本 |
| `symbolOrPairs` | 符号/交易对数组 |
| `symbols_or_pairs` | snake_case 版本 |

## 5. 密钥与本地隐私字段

| 字段 | 规则 |
|---|---|
| `keyId` | 密钥 ID |
| `oldKeyId` | 旧密钥 ID |
| `newKey` | 新密钥元信息对象 |
| `setDefault` | 是否设为默认 |
| `keepOld` | 轮换后是否保留旧密钥 |
| `newLabel` | 新标签 |
| `labelOverride` | 标签覆盖 |
| `backup` | 备份包对象 |
| `password` | 本地模式必填，解锁密钥/数据 |
| `exportPassword` | 导出备份口令 |
| `storePassword` | 导入后存储口令 |
| `policy` | 策略对象（结构见关联类型） |
| `policyOverride` | 本次调用策略覆盖对象 |
| `challenge` | 挑战字符串 |
| `dataId` | 本地数据 ID |
| `plainText` | 明文 |
| `cipherText` | 密文 |
| `nonce` | nonce |
| `tag` | AEAD tag |
| `proofBundle` | ZK 证明包 |
| `valid` | 校验是否通过（布尔值） |

## 6. 升级与分页字段

| 字段 | 规则 |
|---|---|
| `channel` | 升级通道：`stable` / `beta` / `canary` |
| `packageNames` | 目标包名数组 |
| `offlineBundlePath` | 离线升级包路径 |
| `plan` | 离线升级计划对象 |
| `hooks` | 升级钩子对象 |
| `applied` | 是否已应用（布尔值） |
| `updated` | 是否更新成功（布尔值） |
| `rollbackAvailable` | 是否可回滚（布尔值） |
| `cursor` | 分页游标 |
| `limit` | 分页上限 |
| `includeDomains` | 聚合查询包含的域数组 |

## 7. 通用容器参数

| 字段 | 规则 |
|---|---|
| `input` / `input?` | 复合参数对象，具体结构见方法页“关联类型字段” |
| `options` | 客户端初始化选项对象 |
| `resolver` / `resolver?` | 策略解析器函数 |
| `transport` / `transport?` | 进程内 RPC 传输器 |
| `router` / `router?` | 外链路由器实例 |
| `mgr` / `mgr?` | 本地管理器实例 |
