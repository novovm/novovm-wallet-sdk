# sdkSetUpgradePolicy

## 1. Method Overview
- SDK signature: `sdkSetUpgradePolicy(policy)`
- RPC mapping: `sdk_setUpgradePolicy`
- Category: 07-upgrade

## 2. Input
- Input spec: `CoreUpgradePolicy`

### 2.1 Field Rules
| Field | Rule |
|---|---|
| policy | See [FIELD-DICTIONARY](../FIELD-DICTIONARY.md). |

## 3. Output
- Output spec: `{ updated: boolean }`

### 3.1 Output Field Rules
| Field | Rule |
|---|---|
| updated | See [FIELD-DICTIONARY](../FIELD-DICTIONARY.md). |
| boolean | See [FIELD-DICTIONARY](../FIELD-DICTIONARY.md). |

## 4. Referenced Types
### CoreUpgradePolicy
| Field | Type |
|---|---|
| autoUpgradeEnabled | boolean |
| channel | UpgradeChannel |
| allowMajorUpgrade | boolean |
| offlineBundleOnly | boolean |
| pinnedVersion? | string |


## 5. SDK Example
```ts
const result = await client.sdkSetUpgradePolicy(
{
  "policy": "example_policy"
}
);
```

## 6. JSON-RPC Request Example
```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "sdk_setUpgradePolicy",
  "params": []
}
```

## 7. Success Response Example
```json
{
  "ok": true,
  "method": "sdkSetUpgradePolicy",
  "result": {
    "updated": "example_updated",
    "boolean": "example_boolean"
  }
}
```

## 8. Error Codes
- Full list: [ERROR-CODE-DICTIONARY](../ERROR-CODE-DICTIONARY.md)

| Code | Meaning | Trigger | Advice |
|---|---|---|---|
| INVALID_PARAMS | Parameter validation failed | Missing required fields, invalid types, invalid values | Validate against method field rules |
| UPSTREAM_RPC_ERROR | Upstream RPC returned error | Node-side business or execution failure | Inspect upstream error payload and fix request |
| INTERNAL_ERROR | Internal SDK/runtime error | Unhandled internal failure | Collect context and retry, then upgrade/report if persistent |