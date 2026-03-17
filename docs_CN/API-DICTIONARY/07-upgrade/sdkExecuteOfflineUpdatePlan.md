# sdkExecuteOfflineUpdatePlan

## 1. 方法定位
- SDK 方法签名：sdkExecuteOfflineUpdatePlan(plan, hooks)
- RPC 映射：本地离线引擎
- 所属分类：07-upgrade

## 2. 入参总览
- 规格：PreparedOfflineUpdatePlan, UpdateActivationHooks

### 2.1 入参字段字典
| 字段 | 可选值/规则 |
|---|---|
| plan | 离线升级执行计划对象。 |
| hooks | 升级生命周期钩子对象。 |

## 3. 回参总览
- 规格：OfflineUpdateExecutionResult

### 3.1 回参字段字典
| 字段 | 规则 |
|---|---|
| result | 按 OfflineUpdateExecutionResult 返回。 |

## 4. 关联类型字段
- 无命名类型引用。

## 5. SDK 调用示例（完整）
```ts
const result = await client.sdkExecuteOfflineUpdatePlan({"packageNames":["sdk-ts"],"channel":"stable"}, {"beforeActivate":"<fn>","afterActivate":"<fn>"});
```

## 6. JSON-RPC 请求示例
- 该方法为 SDK 组合/本地方法，不对应单一 RPC 方法。

## 7. 成功响应示例
```json
{
  "ok": true,
  "method": "sdkExecuteOfflineUpdatePlan",
  "result": "ok"
}
```

## 8. 失败响应示例
```json
{
  "ok": false,
  "method": "sdkExecuteOfflineUpdatePlan",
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