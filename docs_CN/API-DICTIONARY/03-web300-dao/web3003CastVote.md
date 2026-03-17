# web3003CastVote

## 1. 方法定位
- SDK 方法签名：web3003CastVote(input)
- RPC 映射：web3003_castVote
- 所属分类：03-web300-dao

## 2. 入参总览
- 规格：{ proposalId, voter, vote, weight? }

### 2.1 入参字段字典
| 字段 | 可选值/规则 |
|---|---|
| proposalId | 提案 ID。 |
| voter | 投票人地址/标识。 |
| vote | 投票值；for/against/abstain。 |
| weight | 投票权重，数字或数字字符串。 |

## 3. 回参总览
- 规格：DaoVoteReceipt

### 3.1 回参字段字典
| 字段 | 规则 |
|---|---|
| result | 按 DaoVoteReceipt 返回。 |

## 4. 关联类型字段
### DaoVoteReceipt
| 字段 | 类型 |
|---|---|
| proposalId | string |
| voter | string |
| vote | "for" | "against" | "abstain" | string |
| txHash? | string |


## 5. SDK 调用示例（完整）
```ts
const result = await client.web3003CastVote(
{
  "proposalId": "proposal_001",
  "voter": "0x3333333333333333333333333333333333333333",
  "vote": "for",
  "weight": "1"
}
);
```

## 6. JSON-RPC 请求示例
```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "web3003_castVote",
  "params": [
    {
      "proposalId": "proposal_001",
      "voter": "0x3333333333333333333333333333333333333333",
      "vote": "for",
      "weight": "1"
    }
  ]
}
```

## 7. 成功响应示例
```json
{
  "ok": true,
  "method": "web3003CastVote",
  "result": "ok"
}
```

## 8. 失败响应示例
```json
{
  "ok": false,
  "method": "web3003CastVote",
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