# sdkSetUpgradePolicy

## 1. 方法定位
- SDK 方法签名：sdkSetUpgradePolicy(policy)
- RPC 映射：sdk_setUpgradePolicy
- 所属分类：07-upgrade

## 2. 入参总览
- 规格：CoreUpgradePolicy

### 2.1 入参字段字典
| 字段 | 可选值/规则 |
|---|---|
| policy | 策略对象；结构见关联类型字段。 |

## 3. 回参总览
- 规格：{ updated: boolean }

### 3.1 回参字段字典
| 字段 | 规则 |
|---|---|
| updated | 是否更新成功，布尔值。 |

## 4. 关联类型字段
### CoreUpgradePolicy
| 字段 | 类型 |
|---|---|
| autoUpgradeEnabled | boolean |
| channel | UpgradeChannel |
| allowMajorUpgrade | boolean |
| offlineBundleOnly | boolean |
| pinnedVersion? | string |


## 5. SDK 调用示例（完整）
```ts
const result = await client.sdkSetUpgradePolicy({"allowMajorUpgrade":false,"offlineBundleOnly":false,"autoUpgradeEnabled":false,"channel":"stable"});
```

## 6. JSON-RPC 请求示例
```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "sdk_setUpgradePolicy",
  "params": []
}
```

## 7. 成功响应示例
```json
{
  "ok": true,
  "method": "sdkSetUpgradePolicy",
  "result": {
    "updated": true
  }
}
```

## 8. 失败响应示例
```json
{
  "ok": false,
  "method": "sdkSetUpgradePolicy",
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
| UPDATE_POLICY_REJECTED | 升级策略拒绝 | channel/major/pinnedVersion 不满足策略 | 调整升级策略或选择兼容版本 |
| PACKAGE_NOT_FOUND | 升级包不存在 | packageNames 或离线包路径错误 | 检查 packageNames 与 offlineBundlePath |
| ROLLBACK_NOT_AVAILABLE | 回滚不可用 | 当前版本没有可回滚快照 | 先执行可回滚升级流程再尝试回滚 |
| INTERNAL_ERROR | 内部错误 | 未知异常或未分类错误 | 保留请求/错误上下文并重试；必要时升级 SDK |