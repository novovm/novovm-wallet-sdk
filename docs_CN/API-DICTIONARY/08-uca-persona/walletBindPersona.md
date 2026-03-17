# walletBindPersona

## 1. 方法定位
- SDK 方法签名：walletBindPersona(input)
- RPC 映射：wallet_bindPersona
- 所属分类：08-uca-persona
- 说明：-

## 2. 入参总览
- 规格：PersonaBindInput

### 2.1 入参字段字典
| 字段 | 可选值/规则 |
|---|---|
| input | 复合参数对象；结构见本页关联类型字段。 |

## 3. 回参总览
- 规格：PersonaBinding

### 3.1 回参字段字典
| 字段 | 规则 |
|---|---|
| result | 按 PersonaBinding 返回。 |

## 4. 关联类型字段
### PersonaBindInput
| 字段 | 类型 |
|---|---|
| ucaId | string |
| domain | WalletDomainOrExternal |
| chainNamespace? | string |
| chainId | string |
| address | string |
| keyProfile? | PersonaKeyProfile |
| label? | string |
| setDefault? | boolean |
| extra? | Record<string, unknown> |

### PersonaBinding
| 字段 | 类型 |
|---|---|
| personaId | string |
| ucaId | string |
| domain | WalletDomainOrExternal |
| chainNamespace | string |
| chainId | string |
| address | string |
| keyProfile | PersonaKeyProfile |
| label? | string |
| isDefault | boolean |
| extra? | Record<string, unknown> |
| createdAt | string |
| updatedAt | string |


## 5. SDK 调用示例（完整）
```ts
const result = await client.walletBindPersona({"example":"see-associated-types"});
```

## 6. JSON-RPC 请求示例
```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "wallet_bindPersona",
  "params": []
}
```

## 7. 成功响应示例
```json
{
  "ok": true,
  "method": "walletBindPersona",
  "result": "ok"
}
```

## 8. 失败响应示例
```json
{
  "ok": false,
  "method": "walletBindPersona",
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
| UCA_NOT_FOUND | UCA 不存在 | ucaId 未创建或已删除 | 先创建 UCA 或检查 ucaId |
| PERSONA_NOT_FOUND | Persona 不存在 | 地址映射未绑定或已解绑 | 先 walletBindPersona，再执行交易 |
| PERSONA_ALREADY_BOUND | Persona 已绑定到其他 UCA | 同一 persona 重复绑定 | 先解绑旧绑定，再绑定新 UCA |