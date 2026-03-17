# NOVOVM Wallet SDK 版本说明（2026-03-17）

## 1. 版本策略
- 采用语义化版本：
  - `MAJOR.MINOR.PATCH`
- 兼容性口径：
  - 同 `MAJOR`：目标 API 兼容。
  - `MINOR`：向后兼容的功能新增。
  - `PATCH`：向后兼容的修复。

## 2. 当前版本
- 版本号：`1.0.0`
- 日期：`2026-03-17`
- Release Tag：`v1.0.0`

## 3. v1.0.0 重点内容
- 统一钱包 SDK 能力面：
  - NOVOVM 主网 + EVM 插件 + 外链工具层。
- Key SDK Lite A/B 基线：
  - A 模式：二维码分片签名流。
  - B 模式：USB 会话签名流。
- 本地优先安全模块：
  - 密钥管理、用户身份、本地隐私与 ZK 能力接口。
- 交易进度/状态回调能力（便于 DApp UI）。
- 核心自动升级控制面与离线升级执行接口。
- AOEM FFI Lite 多平台资产：
  - Windows/Linux/macOS x64。

## 4. v1.0.0 产物清单
- `novovm-wallet-sdk-1.0.0.tgz`
- `novovm-key-sdk-lite-1.0.0.tgz`
- `novovm-key-sdk-lite-rust-1.0.0.crate`
- `novovm-wallet-sdk-rust-src-1.0.0.zip`
- `aoem-ffi-lite-windows-x64.dll`
- `aoem-ffi-lite-linux-x64.so`
- `aoem-ffi-lite-macos-x64.dylib`

## 5. 已知限制
- `novovm-wallet-sdk-rust` 在本版本按源码包分发（source zip）。
- 移动端生产接入建议强制 pin 版本并校验 artifact hash。

## 6. 升级建议
1. 升级前先备份本地账户/密钥快照。  
2. 替换 SDK 包后先跑 smoke。  
3. 重点验证：域探测、组合资产查询、一调用交易流程。  
4. 灰度发布并启用回滚策略。  
