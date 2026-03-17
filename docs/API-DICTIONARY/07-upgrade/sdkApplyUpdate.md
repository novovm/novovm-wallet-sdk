# sdkApplyUpdate

## 1. Method Overview
- SDK signature: `sdkApplyUpdate(input)`
- RPC mapping: `sdk_applyUpdate`
- Category: 07-upgrade

## 2. Input
- Input spec: `{ channel?, packageNames?, offlineBundlePath? }`

### 2.1 Field Rules
| Field | Rule |
|---|---|
| channel | Allowed: stable / beta / canary. |
| packageNames | Package name list. |
| offlineBundlePath | Offline bundle path. |

## 3. Output
- Output spec: `{ applied: boolean; rollbackAvailable: boolean }`

### 3.1 Output Field Rules
| Field | Rule |
|---|---|
| applied | See [FIELD-DICTIONARY](../FIELD-DICTIONARY.md). |
| boolean | See [FIELD-DICTIONARY](../FIELD-DICTIONARY.md). |
| rollbackAvailable | See [FIELD-DICTIONARY](../FIELD-DICTIONARY.md). |

## 4. Referenced Types
- No named type reference found in API spec text.

## 5. SDK Example
```ts
const result = await client.sdkApplyUpdate(
{
  "channel": "stable",
  "packageNames": "example_packageNames",
  "offlineBundlePath": "./bundles/sdk-offline-v1.zip"
}
);
```

## 6. JSON-RPC Request Example
```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "sdk_applyUpdate",
  "params": [
    {
      "channel": "stable",
      "packageNames": "example_packageNames",
      "offlineBundlePath": "./bundles/sdk-offline-v1.zip"
    }
  ]
}
```

## 7. Success Response Example
```json
{
  "ok": true,
  "method": "sdkApplyUpdate",
  "result": {
    "applied": "example_applied",
    "boolean": "example_boolean",
    "rollbackAvailable": "example_rollbackAvailable"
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