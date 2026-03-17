# web3009BuildAtomicSwap

## 1. 方法定位
- SDK 方法签名：web3009BuildAtomicSwap(input)
- RPC 映射：web3009_buildAtomicSwap
- 所属分类：04-web300-dex-price

## 2. 入参总览
- 规格：{ ucaId?, poolId, tokenIn, tokenOut, amountIn, minAmountOut, deadlineUnix }

### 2.1 入参字段字典
| 字段 | 可选值/规则 |
|---|---|
| ucaId | 统一账户 ID（UCA）。 |
| poolId | AMM 池 ID。 |
| tokenIn | 输入资产 ID。 |
| tokenOut | 输出资产 ID。 |
| amountIn | 输入数量，字符串，最小单位。 |
| minAmountOut | 最小可接受输出数量，字符串，最小单位。 |
| deadlineUnix | 截止时间（Unix 秒时间戳）。 |

## 3. 回参总览
- 规格：unknown

### 3.1 回参字段字典
| 字段 | 规则 |
|---|---|
| result | 按 unknown 返回。 |

## 4. 关联类型字段
- 无命名类型引用。

## 5. SDK 调用示例（完整）
```ts
const result = await client.web3009BuildAtomicSwap(
{
  "ucaId": "uca_20260317_demo",
  "poolId": "pool_btc_usdt_001",
  "tokenIn": "BTC",
  "tokenOut": "USDT",
  "amountIn": "100000",
  "minAmountOut": "99000",
  "deadlineUnix": 1760000000
}
);
```

## 6. JSON-RPC 请求示例
```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "web3009_buildAtomicSwap",
  "params": [
    {
      "ucaId": "uca_20260317_demo",
      "poolId": "pool_btc_usdt_001",
      "tokenIn": "BTC",
      "tokenOut": "USDT",
      "amountIn": "100000",
      "minAmountOut": "99000",
      "deadlineUnix": 1760000000
    }
  ]
}
```

## 7. 成功响应示例
```json
{
  "ok": true,
  "method": "web3009BuildAtomicSwap",
  "result": "ok"
}
```

## 8. 失败响应示例
```json
{
  "ok": false,
  "method": "web3009BuildAtomicSwap",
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
| INSUFFICIENT_BALANCE | 余额不足 | 转账金额+手续费超出可用余额 | 先查询余额，降低 amount 或补充余额 |
| POLICY_REJECTED | 策略门禁拒绝 | UCA 策略（白名单/额度/域链约束）判定不通过 | 调整策略或更换目标地址/金额后重试 |