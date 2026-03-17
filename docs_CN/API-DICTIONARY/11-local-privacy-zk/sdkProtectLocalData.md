# sdkProtectLocalData

## 1. 方法定位
- SDK 方法签名：sdkProtectLocalData(input)
- RPC 映射：sdk_protectLocalData
- 所属分类：11-local-privacy-zk
- 说明：本地模式必须 `userId/password`。

## 2. 入参总览
- 规格：{ userId?, password?, dataId, plainText, policyOverride? }

### 2.1 入参字段字典
| 字段 | 可选值/规则 |
|---|---|
| userId | 用户 ID。 |
| password | 本地模式必填，用于解锁密钥或本地数据。 |
| dataId | 本地数据 ID。 |
| plainText | 明文数据。 |
| policyOverride | 临时策略覆盖对象；仅当前调用生效。 |

## 3. 回参总览
- 规格：LocalDataProtectResult

### 3.1 回参字段字典
| 字段 | 规则 |
|---|---|
| result | 按 LocalDataProtectResult 返回。 |

## 4. 关联类型字段
### LocalDataProtectResult
| 字段 | 类型 |
|---|---|
| dataId | string |
| cipherText | string |
| nonce | string |
| tag? | string |
| seal? | LocalDataSeal |


## 5. SDK 调用示例（完整）
```ts
const result = await client.sdkProtectLocalData(
{
  "userId": "user_20260317_demo",
  "password": "Passw0rd!Example",
  "dataId": "local_data_001",
  "plainText": "example-plain-text",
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
  "method": "sdk_protectLocalData",
  "params": [
    {
      "userId": "user_20260317_demo",
      "password": "Passw0rd!Example",
      "dataId": "local_data_001",
      "plainText": "example-plain-text",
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
  "method": "sdkProtectLocalData",
  "result": "ok"
}
```

## 8. 失败响应示例
```json
{
  "ok": false,
  "method": "sdkProtectLocalData",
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
| LOCAL_DATA_NOT_FOUND | 本地数据不存在 | dataId 对应的本地密文/seal 不存在 | 先检查 dataId 或重新执行 protect 流程 |
| ZK_PROOF_INVALID | ZK 证明无效 | proofBundle 与 challenge/dataId 不匹配 | 重新生成证明并校验 challenge 一致 |
| INTERNAL_ERROR | 内部错误 | 未知异常或未分类错误 | 保留请求/错误上下文并重试；必要时升级 SDK |