# NOVOVM Wallet SDK 开发规则（参照 SuperVM 口径）- 2026-03-16

## A. 命名与定位
- 项目文档必须明确区分：
  - `[NOVOVM-MAINNET]` 主网原生能力
  - `[EVM-PLUGIN]` 插件兼容能力
- 禁止将插件能力描述为“主链替代”。

## B. 接口规则
- 必须保留域探测接口：
  - `novovm_getSurfaceMap`
  - `novovm_getMethodDomain`
- 新增方法必须在 `specs/jsonrpc/` 先落契约再落代码。

## C. 变更铁律
- 不得在 SDK 内隐式改写链语义（尤其 nonce/chain_id 语义）。
- 不得把主网域和插件域自动混写；调用者必须可显式观察域归属。
- 涉及公共契约破坏（方法名、返回结构、错误码）必须先评审。

## D. 性能规则
- 默认支持批量请求。
- 默认连接复用，不做每次新建连接。
- 写路径优先 raw tx；`eth_sendTransaction` 作为兼容层能力保留。

## D1. 密码学规则（AOEM 优先）
- 钱包密码学能力优先走 `AOEM FFI`（能力可探测、可协商）。
- 若 AOEM 当前未导出所需符号，可在 SDK 临时软件实现兜底，但必须记录“待 AOEM 接线项”。
- 禁止在 SDK 层静默降级到弱安全参数。

## D2. 账户规则（统一账户主控）
- `UCA` 是主身份；插件地址（如 EVM 地址）是 Persona 映射视图。
- 必须满足 `1 PersonaAddress -> 1 UCA` 唯一性约束。
- 禁止插件域绕过 UCA 直接形成“独立账户主控”。

## E. 文档规则
- 每次可见能力变更，同步更新：
  - `README.md`
  - `specs/jsonrpc/*`
  - `docs_CN/*` 台账

## F. Key SDK Lite 规则
- 硬件端采用瘦身协议：只接受 `SignIntentV1`，只返回 `SignResultV1`。
- 禁止在硬件端实现 RPC 路由、DEX 报价、业务策略引擎。
- A（扫码）与 B（USB-C）必须共用同一 intent/result 结构，防协议分叉。
- A（扫码）必须支持分片帧重组与帧级校验，避免大 payload 丢帧误签。
- B（USB-C）必须走会话状态机（含 timeout），并校验 `sessionId + intentId`。
- B（USB-C）建议启用 `challenge echo` 握手校验，避免回包重放或串会话复用。
- 硬件适配层必须通过统一 transport 接口接入（如串口/HID），禁止把厂商私有协议直接耦合到 `signer_router`。

## G. 多币种资产层规则（含未融合链）
- 多币种统一接口必须显式带 `domain + chain + standard + assetId`，禁止隐式推断。
- 对未融合链，仅能通过 `wallet_ext_*` 工具层调用，禁止伪装成 `novovm_mainnet` 或 `evm_plugin`。
- `wallet_getPortfolio` 可聚合多域数据，但返回里必须保留每条资产的域信息，防资产来源混淆。
- DApp 如果只允许主网资产，必须显式过滤域，不得默认信任所有外链 connector。

## H. 核心 SDK 自动升级规则
- 自动升级必须执行三步校验：`manifest 签名 -> artifact hash -> 兼容性检查`。
- 默认通道是 `stable`；`major` 升级必须显式允许（`allow_major_upgrade=true`）。
- 升级失败必须可自动回滚到上一个可用版本，并记录审计事件。
- 离线模式必须支持 `manifest + sig + artifacts` 本地导入。
- SDK 内禁止静默强制升级；用户必须可配置 `pinned_version` 或关闭自动升级。

## I. 进度汇报规则（查询/交易）
- SDK 必须支持进度回调，供 DApp 构建高级交互效果。
- 查询流最少阶段：`start -> request_sent -> response_received -> done/failed`。
- 交易流最少阶段：`start -> submitted -> polling -> confirmed/failed`。
- 进度事件必须包含 `flowId`，便于 UI 将并发请求正确归并。
- `polling` 事件必须带状态快照（例如 tx status），不能只给百分比。

## J. 用户身份与 KYC 规则
- 必须提供统一用户能力：注册、资料修改、密码修改。
- KYC 是可选能力，不得作为 SDK 基础功能强制门槛。
- `kycMode=none` 必须等价可用，且不会阻断钱包基础能力。

## K. 本地数据隐私/ZK 规则
- SDK 产生的本地敏感数据必须默认加密（`aead`）。
- 允许按策略开启 `privacy_commitment` 或 `privacy_zk`。
- 隐私/ZK 能力优先本地 AOEM FFI，不走默认远程明文处理。
- 当前 Rust 实现已接 AOEM `bulletproof/ringct/groth16` prove/verify auto 路径，AOEM 缺失时自动回退本地存根。
- 当前 TS 实现已接 `AoemProofProvider` 协商与证明路由，provider 未注入或能力不满足时自动回退本地存根。
- TS 侧 AOEM 推荐通过 `aoem_provider.ts` 注入统一 bridge，不得在业务层散落不同证明格式。
- 改密流程必须支持重加密本地数据，避免“改密不改密文”的伪安全。
- 本地安全状态必须支持持久化导入导出（快照/文件），并禁止明文密钥出现在快照中。

## L. 进度显示规则（执行节奏）
- 每一轮开发收口后必须输出一次进度百分比。
- 进度至少包含两项：
  - `本轮工作包进度`（例如 `WP-05: 40% -> 55%`）
  - `项目总体进度`（例如 `Wallet SDK Overall: 28%`）
- 进度更新必须与实际代码/文档落地同步，禁止只改百分比不落实现。

## M. UCA 交易策略规则
- `walletTransferByUcaWithLocalSigner(...)` 必须支持策略注入（`ucaTransferPolicyResolver`）。
- 策略判定必须发生在签名前，禁止“先签后拦截”。
- 最小策略集：`allowedDomains`、`allowedChains`、`allowlistTo/denylistTo`、`maxAmountPerTxByAsset`。
- 策略失败必须返回可判定错误码语义，禁止静默降级放行。
