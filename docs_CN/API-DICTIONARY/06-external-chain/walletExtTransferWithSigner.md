# walletExtTransferWithSigner

## 1. 方法定位
- SDK 方法签名：walletExtTransferWithSigner(input)
- RPC 映射：组合调用
- 所属分类：06-external-chain
- 说明：外链一调用流程。

## 2. 入参总览
- 规格：{ connector, chain, assetId, from, to, amount, standard?, tokenAddress?, signer, ... }

### 2.1 入参字段字典
| 字段 | 可选值/规则 |
|---|---|
| connector | 可选值: evm / btc / solana / ton / tron。 |
| chain | 链标识字符串；示例: mainnet / 1 / bitcoin-mainnet / solana-mainnet-beta。 |
| assetId | 资产标识；示例: NOVO / USDT / BTC。 |
| from | 来源地址；必须与签名账户一致。 |
| to | 目标地址。 |
| amount | 字符串，使用最小单位，禁止浮点。 |
| standard | EVM 可选；可选值: native / erc20，默认 native。 |
| tokenAddress | EVM erc20 可选；不填时会尝试按 chain + assetId 自动解析（如主网 USDT）。 |
| signer | 实现 TransferIntentSigner 的签名器。 |

## 3. 回参总览
- 规格：{ built, sign, submit, finalStatus? }

### 3.1 回参字段字典
| 字段 | 规则 |
|---|---|
| built | 已构建交易对象。 |
| sign | 签名结果对象。 |
| finalStatus | 最终状态查询原文结果。 |

## 4. 关联类型字段
- 无命名类型引用。

## 5. SDK 调用示例（完整）
```ts
const result = await client.walletExtTransferWithSigner(
{
  "connector": "evm",
  "chain": "1",
  "standard": "erc20",
  "assetId": "USDT",
  "from": "0x1111111111111111111111111111111111111111",
  "to": "0x2222222222222222222222222222222222222222",
  "amount": "1000000",
  "signer": "<TransferIntentSigner>"
}
);
```

## 6. JSON-RPC 请求示例
- 该方法为 SDK 组合/本地方法，不对应单一 RPC 方法。

## 7. 成功响应示例
```json
{
  "ok": true,
  "method": "walletExtTransferWithSigner",
  "result": {
    "built": {
      "unsignedPayload": "0xunsigned...",
      "signIntentId": "intent_20260317_0001"
    },
    "sign": {
      "signedPayload": "0xsigned...",
      "signerMode": "usb_c"
    },
    "finalStatus": {
      "status": "confirmed",
      "receipt": {
        "status": "0x1"
      }
    }
  }
}
```

## 8. 失败响应示例
```json
{
  "ok": false,
  "method": "walletExtTransferWithSigner",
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
