# userSetKycPreference

## 1. 方法定位
- SDK 方法签名：userSetKycPreference(input)
- RPC 映射：wallet_userSetKycPreference
- 所属分类：10-user-identity
- 说明：KYC 非强制。

## 2. 入参总览
- 规格：{ userId, kycMode, consent? }

### 2.1 入参字段字典
| 字段 | 可选值/规则 |
|---|---|
| userId | 用户 ID。 |
| kycMode | 可选值: none / basic / enhanced。 |
| consent | KYC 同意标记，布尔值。 |

## 3. 回参总览
- 规格：{ updated, kycMode }

### 3.1 回参字段字典
| 字段 | 规则 |
|---|---|
| updated | 是否更新成功，布尔值。 |
| kycMode | 可选值: none / basic / enhanced。 |

## 4. 关联类型字段
- 无命名类型引用。

## 5. SDK 调用示例（完整）
```ts
const result = await client.userSetKycPreference(
{
  "userId": "user_20260317_demo",
  "kycMode": "none",
  "consent": true
}
);
```

## 6. JSON-RPC 请求示例
```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "wallet_userSetKycPreference",
  "params": [
    {
      "userId": "user_20260317_demo",
      "kycMode": "none",
      "consent": true
    }
  ]
}
```

## 7. 成功响应示例
```json
{
  "ok": true,
  "method": "userSetKycPreference",
  "result": {
    "updated": true,
    "kycMode": "none"
  }
}
```

## 8. 失败响应示例
```json
{
  "ok": false,
  "method": "userSetKycPreference",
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
| USER_NOT_FOUND | 用户不存在 | userId 不存在或未注册 | 先注册或确认 userId |
| KYC_CONSENT_REQUIRED | 缺少 KYC 同意 | 接口要求 consent=true 但未提供 | 补充 consent 或改用无需 KYC 的流程 |
| INTERNAL_ERROR | 内部错误 | 未知异常或未分类错误 | 保留请求/错误上下文并重试；必要时升级 SDK |