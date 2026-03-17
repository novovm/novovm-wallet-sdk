# ethGetBalance

## 1. 方法定位
- SDK 方法签名：ethGetBalance(address, blockTag?)
- RPC 映射：eth_getBalance
- 所属分类：02-evm-plugin

## 2. 入参总览
- 规格：[address, blockTag]

### 2.1 入参字段字典
| 字段 | 可选值/规则 |
|---|---|
| address | 链上地址字符串。 |
| blockTag? | EVM 块标签；常用 latest/pending 或十六进制块高。 |

## 3. 回参总览
- 规格：string

### 3.1 回参字段字典
| 字段 | 规则 |
|---|---|
| result | 按 string 返回。 |

## 4. 关联类型字段
- 无命名类型引用。

## 5. SDK 调用示例（完整）
```ts
const result = await client.ethGetBalance('0x1111111111111111111111111111111111111111', 'example_blockTag');
```

## 6. JSON-RPC 请求示例
```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "eth_getBalance",
  "params": [
    "0x1111111111111111111111111111111111111111",
    "example_blockTag"
  ]
}
```

## 7. 成功响应示例
```json
{
  "ok": true,
  "method": "ethGetBalance",
  "result": "0xde0b6b3a7640000"
}
```

## 8. 失败响应示例
```json
{
  "ok": false,
  "method": "ethGetBalance",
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
| UPSTREAM_RPC_ERROR | 上游 RPC 错误 | 节点返回业务错误（含链上拒绝） | 查看 error.message 并按链规则修正交易参数 |