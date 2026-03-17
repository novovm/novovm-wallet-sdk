# NOVOVM AOEM FFI Lite Build and Runbook (2026-03-17)

## 1. Goal
- Move `AOEM FFI Lite` from ABI spec to real buildable `cdylib`.
- Serve wallet SDK and hardware-key side for offline cryptography calls.
- Production default: silent execution, no built-in metrics/log sampling in hot path.

## 2. Code Locations
- Crate: `crates/aoem-ffi-lite`
- Exports: `crates/aoem-ffi-lite/src/lib.rs`
- Probe example: `crates/aoem-ffi-lite/examples/ffi_lite_probe.rs`
- Build scripts:
  - `scripts/build_aoem_ffi_lite.ps1`
  - `scripts/build_aoem_ffi_lite.sh`

## 3. Build Commands

PowerShell:
```powershell
./scripts/build_aoem_ffi_lite.ps1 -Profile release
```

Bash:
```bash
./scripts/build_aoem_ffi_lite.sh release
```

With target triples:
```bash
./scripts/build_aoem_ffi_lite.sh release x86_64-unknown-linux-gnu aarch64-linux-android
```

Artifacts:
```text
artifacts/aoem-ffi-lite/<profile>[/<target>]/
```

## 4. Local Probe
```bash
cargo run -p aoem-ffi-lite --example ffi_lite_probe
```

Or pass explicit dynamic-library path:
```bash
cargo run -p aoem-ffi-lite --example ffi_lite_probe --release -- /abs/path/to/aoem_ffi_lite.dll
```

Probe output includes:
- `abi_version`
- `global_init_rc`
- `recommended_parallelism`
- `version`
- `capabilities`

Note:
- Build scripts already use `cargo metadata.target_directory`.
- Probe resolves dynamic lib by priority:
  - CLI path
  - `CARGO_TARGET_DIR`
  - `cargo metadata`
  - local `target/`

## 5. Current Batch Wire Format
- Current `*_verify_batch_v1` uses JSON bytes as `batch_wire`.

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

## 6. Error Codes
- `0`: success
- `1001/1002`: invalid argument
- `2001`: capability unavailable/unsupported
- `-3001`: runtime error

## 7. Next Steps
- Move JSON batch wire to compact binary wire.
- Produce signed release manifest aligned with SDK update flow.
