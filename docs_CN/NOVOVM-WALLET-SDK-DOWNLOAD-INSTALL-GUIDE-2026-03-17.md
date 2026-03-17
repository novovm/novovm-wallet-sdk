# NOVOVM Wallet SDK 下载与安装说明（2026-03-17）

## 1. 发布入口
- 官方 Release 页面：
  - `https://github.com/novovm/novovm-wallet-sdk/releases`
- 当前稳定版：
  - `v1.0.0`

## 2. v1.0.0 可下载产物
- TypeScript SDK：
  - `novovm-wallet-sdk-1.0.0.tgz`
  - `novovm-key-sdk-lite-1.0.0.tgz`
- AOEM FFI Lite：
  - `aoem-ffi-lite-windows-x64.dll`
  - `aoem-ffi-lite-linux-x64.so`
  - `aoem-ffi-lite-macos-x64.dylib`
- Rust：
  - `novovm-key-sdk-lite-rust-1.0.0.crate`
  - `novovm-wallet-sdk-rust-src-1.0.0.zip`

## 3. TypeScript 安装

### 3.1 从 `.tgz` 安装
```bash
npm install ./novovm-wallet-sdk-1.0.0.tgz
npm install ./novovm-key-sdk-lite-1.0.0.tgz
```

### 3.2 校验版本
```bash
npm ls @novovm/wallet-sdk @novovm/key-sdk-lite
```

## 4. Rust 安装

### 4.1 key-sdk-lite-rust
```bash
cargo add novovm-key-sdk-lite-rust --path /path/to/unpacked/crate-or-source
```

### 4.2 wallet-sdk-rust
- 使用 `novovm-wallet-sdk-rust-src-1.0.0.zip` 解压后，按本地路径依赖接入：
```toml
[dependencies]
novovm-wallet-sdk-rust = { path = "../vendor/novovm-wallet-sdk-rust" }
```

## 5. AOEM FFI Lite 接入
- 将动态库放在应用运行时可搜索路径。
- 在 SDK AOEM bridge/provider 中加载该库。

推荐文件名：
- Windows：`aoem_ffi_lite.dll`
- Linux：`libaoem_ffi_lite.so`
- macOS：`libaoem_ffi_lite.dylib`

## 6. 移动端口径（重要）
- 本 SDK 是独立客户端库，可直接装到手机 App。
- 不强依赖本地 `superVM` 进程。
- 仅在查询/广播/RPC 时联网；本地签名与隐私能力可离线运行。

## 7. 安装后检查清单
- 版本校验通过（`1.0.0`）。
- 基础方法通过（`getSurfaceMap` / `getMethodDomain`）。
- 交易流程 dry-run 通过（`build -> sign -> submit`）。
- 如启用 FFI：探针通过（`abi_version/version/capabilities`）。
