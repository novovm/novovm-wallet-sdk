# NOVOVM SDK Update Manifest v1（2026-03-17）

## 1. 结构

```json
{
  "schema_version": "1",
  "channel": "stable|beta|canary",
  "released_at": "2026-03-17T00:00:00Z",
  "min_updater_version": "1.0.0",
  "packages": [
    {
      "name": "wallet-sdk-ts|wallet-sdk-rust|key-sdk-lite-ts|key-sdk-lite-rust|aoem-ffi-lite",
      "version": "1.0.0",
      "semver_level": "patch|minor|major",
      "artifacts": [
        {
          "platform": "win-x64|linux-x64|linux-arm64|macos-arm64|android-arm64-v8a|ios-xcframework",
          "url": "https://...",
          "sha256": "hex-string",
          "size_bytes": 123
        }
      ],
      "compat": {
        "abi": "v1",
        "requires": ["novovm_getMethodDomain", "novovm_getSurfaceMap"]
      }
    }
  ],
  "rollback": {
    "previous_manifest_url": "https://..."
  }
}
```

## 2. 签名
- Manifest 文件外置签名：`manifest.sig`
- 签名算法建议：
  - `ed25519`（默认）
  - 可选 `mldsa`（抗量子通道）

## 3. 验证顺序
1. 校验 manifest 签名  
2. 校验 artifact hash  
3. 校验平台与 ABI 兼容  
4. 执行升级健康检查

