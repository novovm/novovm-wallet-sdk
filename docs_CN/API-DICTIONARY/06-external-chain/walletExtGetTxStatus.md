# walletExtGetTxStatus

## 1. 方法定位
- SDK 方法签名：walletExtGetTxStatus(input)
- RPC 映射：wallet_ext_getTxStatus
- 所属分类：06-external-chain
- 说明：外链状态。

## 2. 入参总览
- 规格：{ connector, chain, txHash }

### 2.1 入参字段字典
| 字段 | 可选值/规则 |
|---|---|
| connector | 可选值: evm / btc / solana / ton / tron。 |
| chain | 链标识字符串；示例: mainnet / 1 / bitcoin-mainnet / solana-mainnet-beta。 |
| txHash | 交易哈希。 |

## 3. 回参总览
- 规格：{ status, receipt?, txHash?, raw? }

### 3.1 回参字段字典
| 字段 | 规则 |
|---|---|
| receipt | 链上回执对象。 |
| txHash | 交易哈希。 |
| raw | 连接器原始响应对象（透传）。 |

## 4. 关联类型字段
- 无命名类型引用。

## 5. SDK 调用示例（完整）
```ts
const result = await client.walletExtGetTxStatus(
{
  "connector": "btc",
  "chain": "bitcoin-mainnet",
  "txHash": "0xabc123abc123abc123abc123abc123abc123abc123abc123abc123abc123abcd"
}
);
```

## 6. JSON-RPC 请求示例
```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "wallet_ext_getTxStatus",
  "params": [
    {
      "connector": "btc",
      "chain": "bitcoin-mainnet",
      "txHash": "0xabc123abc123abc123abc123abc123abc123abc123abc123abc123abc123abcd"
    }
  ]
}
```

## 7. 成功响应示例
```json
{
  "ok": true,
  "method": "walletExtGetTxStatus",
  "result": {
    "receipt": {
      "blockNumber": "0x12345",
      "status": "0x1"
    },
    "txHash": "0xabc123abc123abc123abc123abc123abc123abc123abc123abc123abc123abcd",
    "raw": {
      "provider": "example",
      "data": "..."
    }
  }
}
```

## 8. 失败响应示例
```json
{
  "ok": false,
  "method": "walletExtGetTxStatus",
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
| UNSUPPORTED_CONNECTOR | 外链 connector 不支持 | connector 不是 evm/btc/solana/ton/tron | 改用受支持 connector，并检查拼写 |
| UPSTREAM_RPC_ERROR | 上游 RPC 错误 | 节点返回业务错误（含链上拒绝） | 查看 error.message 并按链规则修正交易参数 |
| RPC_TIMEOUT | RPC 超时 | 远端节点响应超时或网络不稳定 | 重试、切换节点或提高超时 |
| SIGNATURE_INVALID | 签名无效 | 签名内容与待签名载荷不一致，或签名器返回格式错误 | 重新构建并签名，校验 signIntentId/unsignedPayload 一致 |
| INSUFFICIENT_BALANCE | 余额不足 | 转账金额+手续费超出可用余额 | 先查询余额，降低 amount 或补充余额 |