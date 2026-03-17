# NOVOVM Wallet SDK 全景架构（2026-03-16）

## 1. 目标
- 产出一个“统一钱包 SDK”，对开发者屏蔽主网与插件链接入复杂度。
- 同时服务两个并存域：
  - `[NOVOVM-MAINNET]` 主网原生域
  - `[EVM-PLUGIN]` EVM 插件兼容域

## 2. 域边界（硬约束）
- `SuperVM/NOVOVM 主网` 是唯一主链主体。
- `EVM` 在本项目中仅是插件兼容域，不可描述为“替代主链”。
- SDK 必须保留域探测：
  - `novovm_getSurfaceMap`
  - `novovm_getMethodDomain`

## 3. 架构主线
1. Domain Router：按方法与配置分流到主网域或插件域。  
2. Unified Account Graph：`UCA` 主身份 + 多链 Persona 映射。  
3. Crypto Provider：`AOEM FFI first`，本地软件能力兜底。  
4. Signer Router：A(离线扫码) / B(USB-C) / C(本机) 三模式统一签名抽象。  
5. Multi-Currency Asset Plane：统一资产查询/转账接口（主网/插件/外链工具）。  
6. Core Updater Plane：核心 SDK 自动升级、回滚、通道控制。  
7. User Identity Plane：统一用户注册/资料/密码与可选 KYC。  
8. Local Privacy Plane：本地数据加密、隐私承诺与 ZK 证明。  
9. Progress & UX Plane：查询/交易进度事件流，支持高级交互。  
10. Policy Engine：域隔离、权限、nonce、费率、风控策略。

## 4. 目录职责
- `specs/jsonrpc/`：方法契约与错误契约
- `packages/sdk-ts/`：前端/Node 钱包接入
- `crates/sdk-rust/`：后端/交易系统接入
- `examples/`：最小可运行示例
- `docs_CN/`：设计、规则、台账

## 5. 性能策略
- 默认支持 JSON-RPC batch。
- 默认连接复用。
- 写路径优先 raw tx，减少编码和往返。
- 加密与验证优先走 AOEM 并行能力（按 capability 协商）。

## 6. 多币种与外链工具边界
- 已融合链：
  - `[NOVOVM-MAINNET]`
  - `[EVM-PLUGIN]`
- 未融合链：
  - 通过 `wallet_ext_*` 工具层接入，保持明确 connector 边界。
- 统一资产接口：
  - `wallet_getPortfolio`
  - `wallet_getAssetBalance`
  - `wallet_buildAssetTransfer`
  - `wallet_submitAssetTransfer`
  - `wallet_getAssetTxStatus`

## 7. 核心 SDK 自动升级边界
- 升级控制面接口：
  - `sdk_getUpgradePolicy`
  - `sdk_setUpgradePolicy`
  - `sdk_getCurrentVersions`
  - `sdk_checkForUpdate`
  - `sdk_applyUpdate`
- 升级安全链：
  - manifest 签名校验
  - artifact hash 校验
  - 兼容性与健康检查
  - 激活失败自动回滚

## 8. 进度事件边界
- 进度事件由 SDK 本地生成，不改变 JSON-RPC 基础协议。
- 查询标准阶段：`start/request_sent/response_received/done|failed`。
- 交易标准阶段：`start/submitted/polling/confirmed|failed`。
- 每个事件必须带 `flowId`，支持并发请求可视化。

## 9. 用户身份与本地隐私边界
- 用户身份层用于钱包产品体验，不改写链上账户语义。
- KYC 必须可选，不强制。
- 本地数据保护策略：
  - `aead`（默认）
  - `privacy_commitment`（可选）
  - `privacy_zk`（可选）

## 10. 版本策略
- 先冻结 `V1` 契约，避免接口抖动。
- 新能力优先“增量加字段/新方法”，避免破坏式改名。

## 11. 配套设计文档
- 评估+架构+功能矩阵+排期见：
  - `NOVOVM-WALLET-SDK-CRYPTO-ACCOUNT-ARCH-FUNCTION-MATRIX-2026-03-16.md`
