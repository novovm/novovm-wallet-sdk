# NOVOVM Wallet SDK 评估/架构/功能矩阵/计划（2026-03-16）

## 0. 结论先行
- 本 SDK 定位不变：`[NOVOVM-MAINNET]` 主网原生优先，`[EVM-PLUGIN]` 作为插件兼容域并存，不是二选一。
- 密码学底座采用 `AOEM FFI first`，并在缺口处用 SDK 本地实现兜底，再反推 AOEM 新符号接线。
- 统一账户采用 `UCA -> Persona` 映射模型：`UCA` 是主身份，EVM 地址是可并行映射 Persona。
- 签名路径同时支持 A/B/C 三模式，默认推荐 A（离线扫码）+ B（有线高频），C 作为便捷模式。
- 硬约束：签名/加密/证明默认本地离线执行；联网仅用于查询、广播、状态追踪。
- 资产层补齐方向：统一多币种查询/交易接口 + 未融合链 `wallet_ext_*` 工具层并存。
- 用户侧运维补齐方向：核心 SDK 自动升级（manifest 签名、回滚、离线包）。
- 用户体验补齐方向：统一注册/资料/改密 + 可选 KYC。
- 本地安全补齐方向：SDK 数据默认加密，并可选隐私承诺与 ZK 证明。

---

## 1. 现状评估（基于工作区代码）

### 1.1 AOEM FFI 已可直接复用能力
- 抗量子（MLDSA）：`keygen/sign/verify/verify_batch`。
- 隐私签名：`ring_signature keygen/sign/verify/verify_batch`。
- ZK：`groth16`、`bulletproof`、`ringct` 的 prove/verify/batch。
- 可信外部签名：`kms_sign_v1`、`hsm_sign_v1`。
- 传统链兼容验证：`ed25519_verify(_batch)`、`secp256k1_verify/recover_pubkey`。
- 能力探测：`supports_*` 系列可用于 SDK 运行时能力协商。

### 1.2 对钱包 SDK 仍存在的关键缺口
- `secp256k1`/`ed25519` 的通用 `keygen/sign` 并未在当前 `aoem-bindings` 暴露同级符号（验证能力完整，签名能力更偏 KMS/HSM 路径）。
- 钱包场景需要“可导出地址、可签交易”的稳定接口，不能仅依赖 verify。

### 1.3 评估结论
- 多协议密钥体系可落地，但要分层：
  - `AOEM 直接能力层`：MLDSA/隐私/ZK/KMS/HSM。
  - `SDK 兼容能力层`：secp256k1/ed25519 的本地 keygen/sign（短期），后续切 AOEM 原生符号（中期）。

---

## 2. 架构设计（目标态）

## 2.1 分层
1. Domain Router Layer  
   - 输入方法名/链配置，输出域：`novovm_mainnet` / `evm_plugin` / future plugins。
2. Unified Account Graph Layer  
   - 主体：`UCA`。
   - 映射：`UCA -> Persona(chain, address, key_profile)`。
3. Crypto Provider Layer  
   - `AoemProvider`（优先）+ `SoftwareProvider`（兜底）。
4. Sign Transport Layer  
   - `AirGapQrSigner`（A）/ `UsbSigner`（B）/ `LocalSigner`（C）。
5. Policy & Risk Layer  
   - 域隔离、nonce 规则、费率保护、设备策略、权限策略。

## 2.2 账户模型
- 主键：`uca_id`。
- Persona 键：`(chain_namespace, chain_id, address)`。
- 映射规则：
  - `1 UCA -> N Persona`（允许）。
  - `1 Persona -> 1 UCA`（强唯一）。
- Key Profile（每个 Persona 可选）：
  - `classic`（主流链兼容）
  - `privacy`（隐私签名/证明）
  - `pq`（抗量子）
  - `hybrid`（classic + pq）

## 2.3 密钥策略分层
- Master 级别：`UCA master key`（不直接用于链签名）。
- Persona 级别：按链生成/导入 `sign key`。
- Profile 级别：按业务启用 `privacy key` / `pq key`。

## 2.4 AOEM FFI Lite（最小化建议）
- 不移植整套密码学代码到 SDK，避免双实现分叉。
- 采用最小 ABI：
  - `capabilities_json`
  - `keygen/sign/verify(batch)`
  - `prove/verify(batch)`
  - `create/destroy/free`
  - `recommend_parallelism`
- 运行模式：本地动态库/静态库调用，不依赖网络密码学服务。

---

## 3. ZK/隐私/抗量子在 SDK 的定位

## 3.1 `NOVOVM-MAINNET` 定位
- 默认档：`classic`（确保生态兼容成本最低）。
- 可选档：`privacy`、`pq`、`hybrid`，通过账号策略或应用策略显式开启。
- 原则：不改变共识正确性，不强制所有账户升级；以“能力可选 + 策略可控”推进。

## 3.2 `EVM-PLUGIN` 定位
- 对外语义保持 EVM 兼容（地址、签名、交易格式）。
- 内部可通过 AOEM 做高性能验证/批验证，不改变协议外观。
- 隐私/PQ 能力先作为扩展能力，不强行映射为标准 EVM 交易字段。

## 3.3 能力暴露方式
- SDK 返回 `capability profile`：
  - `supports_pq_signing`
  - `supports_privacy_signing`
  - `supports_zk_proof_local`
  - `supports_hardware_kms_hsm`
- DApp 按 profile 决策 UI 与流程，不做隐式降级。

---

## 4. 私钥生成与存储设计

## 4.1 生成
- 自动模式：BIP39 助记词 + 分层派生（用于 classic 生态兼容）。
- 手动模式：导入私钥 / 助记词 / 硬件设备公钥。
- 推荐：默认自动，手动作为专家模式。

## 4.2 本地存储安全
- 不明文落盘私钥。
- `key blob` 采用 AEAD 加密（设备密钥 + 用户口令 KDF）。
- 优先使用系统安全区：
  - 手机：Secure Enclave / Keystore。
  - 桌面：TPM + OS keychain。
- 元数据与密钥分离存储；日志严禁打印敏感材料。

## 4.3 备份与恢复
- 助记词 + 可选 passphrase。
- 支持“仅观察钱包”模式（无私钥）。
- 支持多签/阈值恢复（后续版本）。

---

## 5. 签名模式 A/B/C 设计

## 5.1 A 模式（主推，离线扫码）
- 手机 DApp 生成 `SignIntent`，编码为 QR（可分片）。
- 硬件 Key 扫码解析并签名，回显 `SignatureQR`。
- 手机扫描签名 QR，组合交易并广播。
- 特点：可完全物理隔离，最强安全边界。

## 5.2 B 模式（USB-C）
- SDK 与硬件 Key 建立有线会话，发送 `SignIntent`，接收签名。
- 特点：低延迟，适合高频操作。

## 5.3 C 模式（本机签名）
- 私钥保存在同设备安全区，SDK 直接请求签名。
- 特点：体验最好；风险高于 A/B，默认只用于低风险账户或测试。

## 5.4 统一签名抽象（关键）
- 三模式共用统一数据结构：
  - `SignIntentV1`（链域、链ID、nonce、fee、payload_hash、policy_hash、expiry）
  - `SignResultV1`（signature、pubkey_hint、device_attestation 可选）
- 这样 DApp 与链适配层无需关心签名通道差异。

## 5.5 联网边界（硬约束）
- A/B/C 签名链路都必须可在无网状态完成签名。
- 不允许“默认远程签名服务”。
- `KMS/HSM` 仅作为可选能力开关，默认关闭远程路径。

---

## 6. 功能设计（V1 -> V2）

## 6.1 核心模块
- `account_manager`：UCA/Persona 映射管理。
- `key_manager`：生成、导入、备份、恢复、轮换。
- `crypto_provider`：AOEM/软件实现选择与能力协商。
- `signer_router`：A/B/C 三模式调度。
- `tx_builder`：`novovm_mainnet` 与 `evm_plugin` 交易构建。
- `policy_engine`：策略校验（域、额度、设备、风控）。

## 6.2 最小 API 草案
- `createUca(profile)`
- `bindPersona(uca_id, chain, address, key_profile)`
- `generateKey(uca_id, chain, algo, mode)`
- `importKey(...)`
- `buildSignIntent(domain, tx_payload)`
- `sign(intent, signer_mode=A|B|C)`
- `broadcast(domain, signed_tx)`
- `getCapabilities()`

---

## 7. 功能矩阵（主网/插件/签名模式）

| 能力 | `[NOVOVM-MAINNET]` | `[EVM-PLUGIN]` | A(离线扫码) | B(USB-C) | C(本机) | 备注 |
|---|---|---|---|---|---|---|
| UCA 主身份 | 必需 | 必需（映射使用） | 支持 | 支持 | 支持 | `UCA` 为主控 |
| Persona 地址映射 | 必需 | 必需 | 支持 | 支持 | 支持 | `1 Persona -> 1 UCA` |
| secp256k1 keygen/sign | 必需（兼容） | 必需（EVM） | 支持 | 支持 | 支持 | 先 SDK 兜底，后 AOEM 化 |
| ed25519 keygen/sign | 推荐 | 可选 | 支持 | 支持 | 支持 | 与主网原生场景相关 |
| MLDSA keygen/sign | 可选 | 可选扩展 | 支持 | 支持 | 支持 | AOEM 原生能力 |
| 隐私签名（ring） | 可选 | 可选扩展 | 支持 | 支持 | 支持 | AOEM 原生能力 |
| ZK prove/verify | 可选 | 可选扩展 | 支持 | 支持 | 支持 | AOEM 原生能力 |
| KMS/HSM 签名 | 推荐 | 推荐 | 可选 | 可选 | 可选 | 生产高价值账户优先 |
| 域探测 (`surface/method`) | 必需 | 必需 | 无关 | 无关 | 无关 | 防域混淆 |
| 多币种统一资产查询/转账 | 必需 | 必需 | 支持 | 支持 | 支持 | `wallet_getPortfolio/wallet_*Transfer` |
| UCA 交易策略模板 | 推荐 | 推荐 | 支持 | 支持 | 支持 | `allowedDomains/allowedChains/allowlistTo/maxAmountPerTxByAsset` |
| 未融合链工具层 | 可选 | 可选 | 支持 | 支持 | 支持 | `wallet_ext_*`，显式 connector（EVM/BTC/Solana/TON/TRON） |
| 核心 SDK 自动升级 | 必需 | 必需 | 无关 | 无关 | 无关 | `sdk_*` 控制面 + rollback |
| 用户注册/资料/改密 | 必需 | 必需 | 支持 | 支持 | 支持 | 统一用户体验层 |
| 可选 KYC | 可选 | 可选 | 支持 | 支持 | 支持 | 默认 `none`，不强制 |
| 本地数据隐私/ZK 保护 | 必需 | 必需 | 支持 | 支持 | 支持 | `aead/privacy_commitment/privacy_zk` |

---

## 8. 排期计划（快速落地版）

## P0（本周）：底座冻结
- 冻结账户与签名数据结构：`UCA/Persona/SignIntentV1`。
- 实装 `crypto_provider` 框架：AOEM 优先 + software fallback。
- 当前状态：Rust 已接 AOEM `bulletproof/ringct/groth16` 本地证明路径；TS 已接 `AoemProofProvider` 能力协商与证明路由（未注入 provider 时自动回退）。
- 交付标准：能完成 A/B/C 的统一签名流程打通（最小闭环）。

## P1（下周）：密钥与账户可用
- 完成 `key_manager`（自动 + 手动导入 + 加密存储）。
- 完成 `account_manager`（UCA 与多链 Persona 管理）。
- 交付标准：创建账户 -> 绑定 EVM Persona -> 签名 -> 广播全链路。

## P2（次周）：策略与生产化
- 加入策略引擎（风控阈值、设备策略、域约束）。
- 加入 KMS/HSM 路由与 capability negotiation。
- 交付标准：同一 SDK 同时支撑主网交易与 EVM 插件交易。

## P3（持续）：AOEM 深接线
- 把 software fallback 的 keygen/sign 逐步替换成 AOEM 原生导出符号。
- 加入隐私/PQ 的应用级策略模板。
- 交付标准：高性能与高安全配置可按 profile 一键切换。

## P4（平台交付）：多端二进制发布
- Desktop：`dll/so/dylib` + Rust/TS 绑定。
- Android：`AAR + .so(arm64/armeabi/x86_64)`。
- iOS：`XCFramework`（静态优先）。
- 交付标准：同一 `SignIntentV1` 在三端行为一致。

## P5（用户运维）：自动升级闭环
- 接入签名 manifest 发布服务。
- 接入版本通道（stable/beta/canary）与 pin 机制。
- 接入失败自动回滚 + 离线升级包导入。
- 交付标准：用户无需重装，即可安全升级 SDK 核心模块。

---

## 9. 立即执行顺序（从现在开始）
1. 先实现 `SignIntentV1 + signer_router(A/B/C)`。
2. 再实现 `UCA + Persona` 管理与持久化。
3. 再实现 `key_manager` 自动/手动与本地加密存储。
4. 最后补齐 profile 策略（classic/privacy/pq/hybrid）与 KMS/HSM 接线。
