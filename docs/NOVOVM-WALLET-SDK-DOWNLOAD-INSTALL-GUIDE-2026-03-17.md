# NOVOVM Wallet SDK Download & Install Guide (2026-03-17)

## 1. Release Channel
- Official release page:
  - `https://github.com/novovm/novovm-wallet-sdk/releases`
- Current stable:
  - `v1.0.0`

## 2. Download Artifacts (v1.0.0)
- TypeScript SDK:
  - `novovm-wallet-sdk-1.0.0.tgz`
  - `novovm-key-sdk-lite-1.0.0.tgz`
- AOEM FFI Lite:
  - `aoem-ffi-lite-windows-x64.dll`
  - `aoem-ffi-lite-linux-x64.so`
  - `aoem-ffi-lite-macos-x64.dylib`
- Rust:
  - `novovm-key-sdk-lite-rust-1.0.0.crate`
  - `novovm-wallet-sdk-rust-src-1.0.0.zip`

## 3. Install (TypeScript)

### 3.1 Install from `.tgz`
```bash
npm install ./novovm-wallet-sdk-1.0.0.tgz
npm install ./novovm-key-sdk-lite-1.0.0.tgz
```

### 3.2 Verify installed version
```bash
npm ls @novovm/wallet-sdk @novovm/key-sdk-lite
```

## 4. Install (Rust)

### 4.1 key-sdk-lite crate (local file install in app project)
```bash
cargo add novovm-key-sdk-lite-rust --path /path/to/unpacked/crate-or-source
```

### 4.2 wallet-sdk-rust
- Use source package `novovm-wallet-sdk-rust-src-1.0.0.zip` and add as local path dependency:
```toml
[dependencies]
novovm-wallet-sdk-rust = { path = "../vendor/novovm-wallet-sdk-rust" }
```

## 5. Install (AOEM FFI Lite)
- Place FFI binary in app runtime searchable path.
- Then wire your SDK AOEM bridge/provider to load this dynamic library.

Recommended naming:
- Windows: `aoem_ffi_lite.dll`
- Linux: `libaoem_ffi_lite.so`
- macOS: `libaoem_ffi_lite.dylib`

## 6. Mobile Integration Notes
- This SDK is independent and can run as a client library on mobile.
- No mandatory local `superVM` process dependency.
- Networking is optional and only for RPC/query/broadcast.
- Local cryptography/signing/proof remain available in offline mode.

## 7. Verification Checklist
- Version check passed (`1.0.0`).
- Basic API call passed (`getSurfaceMap` / `getMethodDomain`).
- Transfer flow dry-run passed (`build -> sign -> submit` mock or testnet).
- If using FFI: ABI probe passed (`abi_version`, `version`, `capabilities`).
