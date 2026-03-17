# NOVOVM AOEM FFI Lite ABI v1（2026-03-17）

## 1. 目标
- 为 `wallet-sdk` / `key-sdk-lite` 提供最小密码学 ABI。
- 保持离线本地调用，不依赖网络密码学服务。
- 避免把 AOEM 全量复杂 ABI 直接暴露给钱包层。

## 2. 动态库命名
- Windows: `aoem_ffi_lite.dll`
- Linux: `libaoem_ffi_lite.so`
- macOS/iOS: `libaoem_ffi_lite.dylib` / framework static variant
- Android: `libaoem_ffi_lite.so`（按 ABI 分发）

## 3. 核心导出符号（C ABI）

```c
// Version / capability
uint32_t aoem_lite_abi_version(void);
const char* aoem_lite_version_string(void);
const char* aoem_lite_capabilities_json(void);
int32_t aoem_lite_global_init(void);

// Memory
void aoem_lite_free(uint8_t* ptr, size_t len);

// Context
void* aoem_lite_create(void);
void  aoem_lite_destroy(void* ctx);
const char* aoem_lite_last_error(void* ctx);

// Host hint
uint32_t aoem_lite_recommend_parallelism(
    uint64_t txs, uint32_t batch, uint64_t key_space, double rw_ratio
);

// Hash
int32_t aoem_lite_sha256_v1(const uint8_t* in, size_t in_len, uint8_t* out32);
int32_t aoem_lite_keccak256_v1(const uint8_t* in, size_t in_len, uint8_t* out32);

// Classic verify
int32_t aoem_lite_ed25519_verify_v1(
    const uint8_t* pk, size_t pk_len,
    const uint8_t* msg, size_t msg_len,
    const uint8_t* sig, size_t sig_len,
    uint32_t* out_ok
);
int32_t aoem_lite_secp256k1_verify_v1(
    const uint8_t* msg32, size_t msg32_len,
    const uint8_t* sig65, size_t sig65_len,
    const uint8_t* pk, size_t pk_len,
    uint32_t* out_ok
);

// PQ (MLDSA)
int32_t aoem_lite_mldsa_keygen_v1(
    uint32_t level,
    uint8_t** out_pk, size_t* out_pk_len,
    uint8_t** out_sk, size_t* out_sk_len
);
int32_t aoem_lite_mldsa_sign_v1(
    uint32_t level,
    const uint8_t* sk, size_t sk_len,
    const uint8_t* msg, size_t msg_len,
    uint8_t** out_sig, size_t* out_sig_len
);
int32_t aoem_lite_mldsa_verify_v1(
    uint32_t level,
    const uint8_t* pk, size_t pk_len,
    const uint8_t* msg, size_t msg_len,
    const uint8_t* sig, size_t sig_len,
    uint32_t* out_ok
);

// Privacy/ZK (batch first)
int32_t aoem_lite_ring_signature_verify_batch_v1(
    const uint8_t* batch_wire, size_t batch_wire_len,
    uint8_t** out_flags, size_t* out_flags_len,
    uint32_t* out_ok
);
int32_t aoem_lite_bulletproof_verify_batch_v1(
    const uint8_t* batch_wire, size_t batch_wire_len,
    uint8_t** out_flags, size_t* out_flags_len,
    uint32_t* out_ok
);
int32_t aoem_lite_ringct_verify_batch_v1(
    const uint8_t* batch_wire, size_t batch_wire_len,
    uint8_t** out_flags, size_t* out_flags_len,
    uint32_t* out_ok
);
```

## 4. 错误码约定
- `0` = success
- `>0` = deterministic failure（参数错误/不支持）
- `<0` = runtime failure（内部执行失败）

推荐区间：
- `1000~1999` 参数校验错误
- `2000~2999` 能力不支持
- `3000~3999` 执行失败

## 5. 线程与并发
- `aoem_lite_global_init` 仅进程级一次。
- `ctx` 允许多实例并发；每个 `ctx` 至少支持可重入 verify/prove 调用。
- batch 接口优先，单条接口用于 fallback。

## 6. 安全边界
- 不导出私钥明文日志能力。
- 所有输出 buffer 由 AOEM 分配，调用方必须 `aoem_lite_free`。
- 不允许 ABI 层默认发起网络请求。

## 7. 兼容策略
- 增量字段通过 `capabilities_json` 暴露。
- ABI 主版本变化必须改符号前缀或库名后缀。
- v1 到 v2 禁止 silent behavior change。

## 8. 当前批验签 wire（v1 落地口径）

> `*_verify_batch_v1` 的 `batch_wire` 当前实现为 `JSON bytes`。

- `aoem_lite_ring_signature_verify_batch_v1`:
  - `[{ "signatureJsonBase64": "...", "messageBase64": "...", "amount": "123" }]`
- `aoem_lite_bulletproof_verify_batch_v1`:
  - `[{ "commitmentBase64": "...", "proofBase64": "...", "bits": 64 }]`
- `aoem_lite_ringct_verify_batch_v1`:
  - `[{ "txPayloadBase64": "...", "txEncoding": 0 }]`

后续可演进为二进制紧凑编码，不改变 ABI 符号。
