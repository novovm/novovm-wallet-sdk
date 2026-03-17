# walletSubmitAssetTransferWithProgress

## 1. 方法定位
- SDK 方法签名：walletSubmitAssetTransferWithProgress(input)
- RPC 映射：wallet_submitAssetTransfer + wallet_getAssetTxStatus
- 所属分类：05-wallet-transfer
- 说明：带进度与状态回调。

## 2. 入参总览
- 规格：提交参数 + 追踪参数

### 2.1 入参字段字典
| 字段 | 可选值/规则 |
|---|---|
| input | 复合参数对象；结构见本页关联类型字段。 |

## 3. 回参总览
- 规格：{ submit, submitStatusSummary, finalStatus?, finalStatusSummary? }

### 3.1 回参字段字典
| 字段 | 规则 |
|---|---|
| submitStatusSummary | 提交阶段状态摘要。 |
| finalStatus | 最终状态查询原文结果。 |
| finalStatusSummary | 最终阶段状态摘要。 |

## 4. 关联类型字段
- 无命名类型引用。

## 5. SDK 调用示例（完整）
```ts
const result = await client.walletSubmitAssetTransferWithProgress({"example":"see-associated-types"});
```

## 6. JSON-RPC 请求示例
```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "wallet_submitAssetTransfer + wallet_getAssetTxStatus",
  "params": []
}
```

## 7. 成功响应示例
```json
{
  "ok": true,
  "method": "walletSubmitAssetTransferWithProgress",
  "result": {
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
  "method": "walletSubmitAssetTransferWithProgress",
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