# NOVOVM AOEM FFI Lite 构建运行手册（2026-03-17）

## 1. 目标
- 将 `AOEM FFI Lite` 从 ABI 文档态推进到可编译 `cdylib`。
- 供钱包 SDK / 硬件 Key 侧离线调用，不走网络密码学服务。
- 默认生产口径：静默执行，不内置日志采样。

## 2. 代码落点
- Rust crate: `crates/aoem-ffi-lite`
- 导出实现: `crates/aoem-ffi-lite/src/lib.rs`
- 探针示例: `crates/aoem-ffi-lite/examples/ffi_lite_probe.rs`
- 构建脚本:
  - `scripts/build_aoem_ffi_lite.ps1`
  - `scripts/build_aoem_ffi_lite.sh`

## 3. 构建命令

PowerShell:

```powershell
./scripts/build_aoem_ffi_lite.ps1 -Profile release
```

Bash:

```bash
./scripts/build_aoem_ffi_lite.sh release
```

指定目标三元组：

```bash
./scripts/build_aoem_ffi_lite.sh release x86_64-unknown-linux-gnu aarch64-linux-android
```

产物目录：

```text
artifacts/aoem-ffi-lite/<profile>[/<target>]/
```

## 4. 本地探针

```bash
cargo run -p aoem-ffi-lite --example ffi_lite_probe
```

或指定动态库绝对路径：

```bash
cargo run -p aoem-ffi-lite --example ffi_lite_probe --release -- /abs/path/to/aoem_ffi_lite.dll
```

探针会打印：
- `abi_version`
- `global_init_rc`
- `recommended_parallelism`
- `version`
- `capabilities`

说明：
- 构建脚本已自动读取 `cargo metadata.target_directory`，兼容全局 target 目录。
- 探针会按“命令行参数 -> `CARGO_TARGET_DIR` -> `cargo metadata` -> 本地 `target/`”顺序定位动态库。

## 5. Batch Wire（当前实现）

> `*_verify_batch_v1` 当前采用 `JSON bytes` 作为 `batch_wire`。

### 5.1 Ring Signature Verify Batch

```json
[
  {
    "signatureJsonBase64": "<base64>",
    "messageBase64": "<base64>",
    "amount": "12345"
  }
]
```

### 5.2 Bulletproof Verify Batch

```json
[
  {
    "commitmentBase64": "<base64>",
    "proofBase64": "<base64>",
    "bits": 64
  }
]
```

### 5.3 RingCT Verify Batch

```json
[
  {
    "txPayloadBase64": "<base64>",
    "txEncoding": 0
  }
]
```

## 6. 错误码
- `0`: 成功
- `1001/1002`: 参数错误
- `2001`: 能力不可用/不支持
- `-3001`: 运行时错误

## 7. 下一步
- 将 JSON wire 升级为二进制紧凑编码（降低解析开销）。
- 按平台输出签名 manifest，与 `WP-12` 的升级链路对齐。
