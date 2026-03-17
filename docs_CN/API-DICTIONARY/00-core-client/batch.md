# batch

## 1. 方法定位
- SDK 方法签名：batch(requests)
- RPC 映射：批量透传
- 所属分类：00-core-client
- 说明：JSON-RPC 批量调用。

## 2. 入参总览
- 规格：Array<{method,params?}>

### 2.1 入参字段字典
| 字段 | 可选值/规则 |
|---|---|
| requests | 批量请求数组，元素: {method, params?}。 |
| method | RPC 方法名字符串。 |
| params | RPC 参数对象或数组。 |

## 3. 回参总览
- 规格：Promise<Array<T>>

### 3.1 回参字段字典
| 字段 | 规则 |
|---|---|
| result | 按 Promise<Array<T>> 返回。 |

## 4. 关联类型字段
- 无命名类型引用。

## 5. SDK 调用示例（完整）
```ts
const result = await client.batch(
{
  "method": "eth_chainId",
  "params": null
}
);
```

## 6. JSON-RPC 请求示例
- 该方法为 SDK 组合/本地方法，不对应单一 RPC 方法。

## 7. 成功响应示例
```json
{
  "ok": true,
  "method": "batch",
  "result": "ok"
}
```

## 8. 失败响应示例
```json
{
  "ok": false,
  "method": "batch",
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
| RPC_TIMEOUT | RPC 超时 | 远端节点响应超时或网络不稳定 | 重试、切换节点或提高超时 |
| CIRCUIT_OPEN | 熔断开启 | 短时间连续失败达到阈值 | 等待熔断窗口结束或切换后端 |
| UPSTREAM_RPC_ERROR | 上游 RPC 错误 | 节点返回业务错误（含链上拒绝） | 查看 error.message 并按链规则修正交易参数 |