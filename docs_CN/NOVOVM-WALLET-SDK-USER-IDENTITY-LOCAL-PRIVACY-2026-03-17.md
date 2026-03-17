# NOVOVM Wallet SDK 用户身份与本地隐私保护方案（2026-03-17）

## 1. 目标
- 提供统一用户能力：
  - 注册
  - 个人信息修改
  - 可选 KYC（不强制）
  - 密码修改
- 提供本地数据保护能力：
  - 默认加密
  - 可选隐私承诺
  - 可选 ZK 证明

## 2. 用户能力边界
- 用户身份层不替代链上账户模型；它服务于钱包产品体验。
- `UCA` 与用户身份可绑定，但仍保持链域语义分离。
- KYC 不强制：`kycMode=none` 为默认可用路径。

## 3. 统一用户方法
- `wallet_userRegister`
- `wallet_userGetProfile`
- `wallet_userUpdateProfile`
- `wallet_userSetKycPreference`
- `wallet_userChangePassword`

## 4. 本地数据保护模式
1. `aead`（默认）
   - 本地数据加密存储（推荐 Argon2id + AEAD）。
2. `privacy_commitment`
   - AEAD + 承诺（commitment/seal），便于完整性证明。
3. `privacy_zk`
   - AEAD + 承诺 + 本地 ZK 证明（由 AOEM 优先提供能力）。

## 5. 本地隐私方法
- `sdk_getLocalDataProtectionPolicy`
- `sdk_setLocalDataProtectionPolicy`
- `sdk_protectLocalData`
- `sdk_recoverLocalData`
- `sdk_getLocalDataSeal`
- `sdk_generateLocalDataZkProof`
- `sdk_verifyLocalDataZkProof`

## 6. 密码修改建议流程
1. 验证旧密码
2. 切换到新密码 KDF 参数
3. 重加密本地密钥与敏感数据
4. 更新本地 seal/commitment
5. 记录审计事件（不含敏感数据）

## 7. 安全规则
- 私钥与助记词禁止明文落盘。
- 禁止日志输出密钥材料、明文数据、原始密码。
- SDK 默认离线可运行；隐私/ZK 相关能力优先本地 AOEM FFI。

## 8. 当前代码落点（MVP）
- TS：`packages/sdk-ts/src/local_security.ts`
  - `LocalSecurityManager`
  - 注册/资料/KYC偏好/改密重加密
  - 本地 `AEAD/commitment/privacy_zk(stub)` 数据保护
  - 快照持久化：`exportSnapshot/importSnapshot/saveToStorage/loadFromStorage`
- Rust：`crates/sdk-rust/src/local_security.rs`
  - `LocalSecurityManager`
  - 同步实现上述 MVP 能力 + 单元测试
  - 文件持久化：`export_json/import_json/save_to_file/load_from_file`
