# walletRotateKey

## 1. 方法定位
- SDK 方法签名：walletRotateKey(input)
- RPC 映射：wallet_rotateKey
- 所属分类：09-key-management
- 说明：本地模式必须传 `password`。

## 2. 入参总览
- 规格：{ keyId, password?, keepOld?, newLabel?, setDefault?, policyOverride? }

### 2.1 入参字段字典
| 字段 | 可选值/规则 |
|---|---|
| keyId | 密钥 ID。 |
| password | 本地模式必填，用于解锁密钥或本地数据。 |
| keepOld | 轮换后是否保留旧密钥。 |
| newLabel | 新的标签字符串。 |
| setDefault | 是否设为默认。 |
| policyOverride | 临时策略覆盖对象；仅当前调用生效。 |

## 3. 回参总览
- 规格：{ oldKeyId, newKey }

### 3.1 回参字段字典
| 字段 | 规则 |
|---|---|
| oldKeyId | 旧密钥 ID。 |
| newKey | 新密钥元信息对象。 |

## 4. 关联类型字段
- 无命名类型引用。

## 5. SDK 调用示例（完整）
```ts
const result = await client.walletRotateKey(
{
  "keyId": "key_20260317_demo",
  "password": "Passw0rd!Example",
  "keepOld": false,
  "newLabel": "rotated-key-20260317",
  "setDefault": true,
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
  "method": "wallet_rotateKey",
  "params": [
    {
      "keyId": "key_20260317_demo",
      "password": "Passw0rd!Example",
      "keepOld": false,
      "newLabel": "rotated-key-20260317",
      "setDefault": true,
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
  "method": "walletRotateKey",
  "result": {
    "oldKeyId": "key_old_20260317_demo",
    "newKey": {
      "isDefault": true,
      "algorithm": "secp256k1",
      "keyId": "key_new_20260317_demo"
    }
  }
}
```

## 8. 失败响应示例
```json
{
  "ok": false,
  "method": "walletRotateKey",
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