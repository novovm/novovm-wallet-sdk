# walletImportKeyBackup

## 1. 方法定位
- SDK 方法签名：walletImportKeyBackup(input)
- RPC 映射：wallet_importKeyBackup
- 所属分类：09-key-management
- 说明：本地模式必须传 `exportPassword/storePassword`。

## 2. 入参总览
- 规格：{ backup, exportPassword?, storePassword?, setDefault?, labelOverride?, policyOverride? }

### 2.1 入参字段字典
| 字段 | 可选值/规则 |
|---|---|
| backup | 密钥备份包对象。 |
| exportPassword | 导出密钥备份口令。 |
| storePassword | 导入后本地存储口令。 |
| setDefault | 是否设为默认。 |
| labelOverride | 导入/恢复时覆盖标签。 |
| policyOverride | 临时策略覆盖对象；仅当前调用生效。 |

## 3. 回参总览
- 规格：ManagedKeyMeta

### 3.1 回参字段字典
| 字段 | 规则 |
|---|---|
| result | 按 ManagedKeyMeta 返回。 |

## 4. 关联类型字段
### ManagedKeyMeta
| 字段 | 类型 |
|---|---|
| keyId | string |
| ucaId? | string |
| domain? | WalletDomainOrExternal |
| chainNamespace | string |
| chainId | string |
| algorithm | KeyAlgorithm |
| keyProfile | PersonaKeyProfile |
| origin | KeyOrigin |
| storageMode | KeyStorageMode |
| label? | string |
| tags? | string[] |
| isDefault | boolean |
| publicHint? | string |
| addressHint? | string |
| extra? | Record<string, unknown> |
| createdAt | string |
| updatedAt | string |


## 5. SDK 调用示例（完整）
```ts
const result = await client.walletImportKeyBackup(
{
  "backup": {
    "version": "v1",
    "cipherText": "base64:...",
    "nonce": "nonce:..."
  },
  "exportPassword": "ExportPass!Example",
  "storePassword": "StorePass!Example",
  "setDefault": true,
  "labelOverride": "imported-key-20260317",
  "policyOverride": {
    "maxFeePerGas": "20000000000"
  }
}
);
```

## 6. JSON-RPC 请求示例
```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "wallet_importKeyBackup",
  "params": [
    {
      "backup": {
        "version": "v1",
        "cipherText": "base64:...",
        "nonce": "nonce:..."
      },
      "exportPassword": "ExportPass!Example",
      "storePassword": "StorePass!Example",
      "setDefault": true,
      "labelOverride": "imported-key-20260317",
      "policyOverride": {
        "maxFeePerGas": "20000000000"
      }
    }
  ]
}
```

## 7. 成功响应示例
```json
{
  "ok": true,
  "method": "walletImportKeyBackup",
  "result": "ok"
}
```

## 8. 失败响应示例
```json
{
  "ok": false,
  "method": "walletImportKeyBackup",
  "error": {
    "code": "INVALID_PARAMS",
    "message": "parameter validation failed",
    "details": [
      "请检查入参字段是否缺失",
      "请检查字段取值是否符合本页入参字段字典约束"
    ]
  }
}
```

## 9. 说明
- 本页 JSON 为开发模板，字段命名与结构以 SDK 当前版本代码为准。
- 字段取值范围、单位、格式以 [FIELD-DICTIONARY](../FIELD-DICTIONARY.md) 为准。
- 若方法含关联类型，请优先按关联类型字段传参，避免只看示例直接硬编码。

## 10. 错误码字典
- 全量错误码总表见 [ERROR-CODE-DICTIONARY](../ERROR-CODE-DICTIONARY.md)。

| 错误码 | 含义 | 触发场景 | 处理建议 |
|---|---|---|---|
| INVALID_PARAMS | 入参校验失败 | 缺少必填字段、字段类型错误、字段值不在可选范围 | 对照方法页入参字段字典与 FIELD-DICTIONARY 修正参数 |
| LOCAL_MODE_PASSWORD_REQUIRED | 本地模式缺少密码 | 本地密钥/隐私接口未传 password | 补充 password 或切换远端模式 |
| KEY_NOT_FOUND | 密钥不存在 | keyId 错误或密钥已删除 | 先调用 walletListKeys/walletGetKeyMeta 确认 keyId |
| INTERNAL_ERROR | 内部错误 | 未知异常或未分类错误 | 保留请求/错误上下文并重试；必要时升级 SDK |