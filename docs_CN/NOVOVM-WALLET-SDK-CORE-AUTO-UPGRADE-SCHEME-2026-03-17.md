# NOVOVM Wallet SDK 核心自动升级方案（2026-03-17）

## 1. 目标
- 给用户提供安全、可回滚、可离线分发的 SDK 自动升级能力。
- 覆盖：
  - `wallet-sdk`（TS/Rust）
  - `key-sdk-lite`（TS/Rust）
  - `aoem_ffi_lite` 本地二进制

## 2. 升级分层
1. Metadata 层  
   - 远端发布 `update manifest`（签名）。
2. Artifact 层  
   - 按平台下载二进制/包（哈希校验）。
3. Activation 层  
   - 原子切换 + 健康检查 + 失败回滚。

## 3. 通道策略
- `stable`：默认通道（生产）
- `beta`：可选通道（预发布）
- `canary`：内测通道（小流量）

## 4. 安全要求
- Manifest 必须签名校验通过才允许升级。
- Artifact 必须哈希校验通过才允许安装。
- 升级前后必须执行 compatibility check：
  - ABI 版本兼容
  - 方法域兼容（`novovm_getMethodDomain`）
  - 关键调用 smoke（balance/quote/sign path）

## 5. 回滚机制
- 每次升级保留上一个可用版本快照。
- 激活失败自动回滚。
- 用户可手动 pin 到指定版本。

## 6. 离线升级
- 支持离线包：
  - `manifest.json`
  - `manifest.sig`
  - `artifacts/*`
- 离线环境通过本地校验与导入完成升级，不依赖网络。

## 7. 多平台发布矩阵
- Desktop: win-x64 / linux-x64 / linux-arm64 / macos-arm64
- Android: arm64-v8a / armeabi-v7a / x86_64
- iOS: xcframework (arm64 + simulator)

## 8. 升级流程（简版）
1. 检查更新（按 channel）  
2. 拉取 manifest 并验签  
3. 下载 artifact 并校验 hash  
4. 预安装到 staging 目录  
5. 运行健康检查  
6. 原子切换 active 指针  
7. 记录升级审计事件  

## 9. 用户控制项
- `auto_upgrade_enabled`（默认 true）
- `channel`（默认 stable）
- `allow_major_upgrade`（默认 false）
- `offline_bundle_only`（默认 false）
- `pinned_version`（可选）

## 10. 失败策略
- Manifest 失败：拒绝升级，保持当前版本。
- 哈希失败：删除包并上报。
- 健康检查失败：自动回滚。
- 连续失败超过阈值：暂停自动升级，转人工处理。

## 11. 代码落点（已实现）
- TS 离线升级执行器：
  - `packages/sdk-ts/src/update_engine.ts`
  - `prepareOfflineUpdatePlan(...)`：manifest 验签、hash 校验、compat 检查、策略门禁
  - `executeOfflineUpdatePlan(...)`：快照捕获、逐包激活、失败回滚
- TS 客户端入口：
  - `packages/sdk-ts/src/client.ts`
  - `sdkPrepareOfflineUpdatePlan(...)`
  - `sdkExecuteOfflineUpdatePlan(...)`
- Rust 离线升级执行器：
  - `crates/sdk-rust/src/update_engine.rs`
  - `prepare_offline_update_plan(...)`
  - `execute_prepared_update_plan(...)`
  - `verify_manifest_signature_ed25519(...)`
- 示例：
  - `examples/ts/update_offline_plan_demo.ts`
  - `examples/rust/update_offline_execute_demo.rs`
