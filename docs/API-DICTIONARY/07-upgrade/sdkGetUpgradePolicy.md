# sdkGetUpgradePolicy

## 1. Method Overview
- SDK signature: `sdkGetUpgradePolicy()`
- RPC mapping: `sdk_getUpgradePolicy`
- Category: 07-upgrade

## 2. Input
- Input spec: none

### 2.1 Field Rules
| Field | Rule |
|---|---|
| none | no input field |

## 3. Output
- Output spec: `CoreUpgradePolicy`

### 3.1 Output Field Rules
| Field | Rule |
|---|---|
| result | returns by `CoreUpgradePolicy` semantics |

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
const result = await client.sdkGetUpgradePolicy();
```

## 6. JSON-RPC Request Example
```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "sdk_getUpgradePolicy",
  "params": []
}
```

## 7. Success Response Example
```json
{
  "ok": true,
  "method": "sdkGetUpgradePolicy",
  "result": "ok"
}
```

## 8. Error Codes
- Full list: [ERROR-CODE-DICTIONARY](../ERROR-CODE-DICTIONARY.md)

| Code | Meaning | Trigger | Advice |
|---|---|---|---|
| INVALID_PARAMS | Parameter validation failed | Missing required fields, invalid types, invalid values | Validate against method field rules |
| UPSTREAM_RPC_ERROR | Upstream RPC returned error | Node-side business or execution failure | Inspect upstream error payload and fix request |
| INTERNAL_ERROR | Internal SDK/runtime error | Unhandled internal failure | Collect context and retry, then upgrade/report if persistent |