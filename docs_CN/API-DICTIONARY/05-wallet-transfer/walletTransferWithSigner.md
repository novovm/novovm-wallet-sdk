# walletTransferWithSigner

## 1. 方法定位
- SDK 方法签名：walletTransferWithSigner(input)
- RPC 映射：组合调用
- 所属分类：05-wallet-transfer
- 说明：一调用：构建->签名->提交->追踪。

## 2. 入参总览
- 规格：{ transfer, signer, waitForFinal?, ... }

### 2.1 入参字段字典
| 字段 | 可选值/规则 |
|---|---|
| transfer | 转账输入对象；结构见关联类型字段。 |
| signer | 实现 TransferIntentSigner 的签名器。 |
| waitForFinal | 布尔值；是否轮询到最终状态。 |

## 3. 回参总览
- 规格：{ built, sign, submit, submitStatusSummary, finalStatus?, finalStatusSummary? }

### 3.1 回参字段字典
| 字段 | 规则 |
|---|---|
| built | 已构建交易对象。 |
| sign | 签名结果对象。 |
| submitStatusSummary | 提交阶段状态摘要。 |
| finalStatus | 最终状态查询原文结果。 |
| finalStatusSummary | 最终阶段状态摘要。 |

## 4. 关联类型字段
- 无命名类型引用。

## 5. SDK 调用示例（完整）
```ts
const result = await client.walletTransferWithSigner(
{
  "transfer": {
    "from": "novo1from...",
    "amount": "1000000",
    "domain": "novovm_mainnet",
    "assetId": "NOVO",
    "standard": "native",
    "chain": "mainnet",
    "to": "novo1to..."
  },
  "signer": "<TransferIntentSigner>",
  "waitForFinal": true
}
);
```

## 6. JSON-RPC 请求示例
- 该方法为 SDK 组合/本地方法，不对应单一 RPC 方法。

## 7. 成功响应示例
```json
{
  "ok": true,
  "method": "walletTransferWithSigner",
  "result": {
    "built": {
      "unsignedPayload": "0xunsigned...",
      "signIntentId": "intent_20260317_0001"
    },
    "sign": {
      "signedPayload": "0xsigned...",
      "signerMode": "usb_c"
    },
    "submitStatusSummary": {
      "statusLabel": "已提交",
      "rawStatus": "submitted",
      "canonicalStatus": "submitted"
    },
    "finalStatus": {
      "status": "confirmed",
      "receipt": {
        "status": "0x1"
      }
    },
    "finalStatusSummary": {
      "statusLabel": "已确认",
      "rawStatus": "confirmed",
      "canonicalStatus": "confirmed"
    }
  }
}
```

## 8. 失败响应示例
```json
{
  "ok": false,
  "method": "walletTransferWithSigner",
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
| INSUFFICIENT_BALANCE | 余额不足 | 转账金额+手续费超出可用余额 | 先查询余额，降低 amount 或补充余额 |
| SIGNATURE_INVALID | 签名无效 | 签名内容与待签名载荷不一致，或签名器返回格式错误 | 重新构建并签名，校验 signIntentId/unsignedPayload 一致 |
| POLICY_REJECTED | 策略门禁拒绝 | UCA 策略（白名单/额度/域链约束）判定不通过 | 调整策略或更换目标地址/金额后重试 |
| UCA_NOT_FOUND | UCA 不存在 | ucaId 未创建或已删除 | 先创建 UCA 或检查 ucaId |
| PERSONA_NOT_FOUND | Persona 不存在 | 地址映射未绑定或已解绑 | 先 walletBindPersona，再执行交易 |
| UPSTREAM_RPC_ERROR | 上游 RPC 错误 | 节点返回业务错误（含链上拒绝） | 查看 error.message 并按链规则修正交易参数 |