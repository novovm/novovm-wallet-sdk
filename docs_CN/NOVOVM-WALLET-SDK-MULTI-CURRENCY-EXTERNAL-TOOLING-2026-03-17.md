# NOVOVM Wallet SDK 多币种与外链工具方案（2026-03-17）

## 1. 目标
- 同一个 SDK 同时支持：
  - `[NOVOVM-MAINNET]` 主网资产
  - `[EVM-PLUGIN]` 插件资产（native/ERC20/ERC721/ERC1155）
  - `external_chain`（未融合链，通过工具层接入）
- 保持统一账户视角（UCA/Persona），但不混淆链域语义。

## 2. 三层模型
1. Hosted Layer（已融合）  
   - 由 SuperVM/插件运行时直接提供。
2. External Tooling Layer（未融合）  
   - 通过 connector 调用外部链 RPC。
3. Unified Asset Facade（SDK 暴露层）  
   - 对 DApp 提供统一查询/交易 API。

## 3. 统一接口
- 组合查询：
  - `wallet_getPortfolio`
  - `wallet_getAssetBalance`
- 交易路径：
  - `wallet_buildAssetTransfer`
  - `wallet_submitAssetTransfer`
  - `wallet_getAssetTxStatus`
- 外链工具：
  - `wallet_ext_getBalance`
  - `wallet_ext_buildUnsignedTransfer`
  - `wallet_ext_broadcastSignedTx`

## 4. 域约束
- 每条资产与交易请求都必须包含：
  - `domain`
  - `chain`
  - `standard`
  - `assetId`
- `wallet_ext_*` 结果必须保留 `connector` 信息。
- 禁止把外链结果伪装为主网或 EVM 插件域。

## 5. 交易签名边界
- 签名始终走统一 `SignIntentV1` 流程（A/B/C）。
- SDK 只构建/路由交易，不在外链工具层放业务策略引擎。

## 6. 推荐推进顺序
1. 先完成统一资产 Facade（读接口）。
2. 再补主网+EVM 写路径统一抽象。
3. 最后接入至少 1 条 external connector 的读写闭环。
