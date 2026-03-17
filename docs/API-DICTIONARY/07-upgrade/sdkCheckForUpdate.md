# sdkCheckForUpdate

## 1. Method Overview
- SDK signature: `sdkCheckForUpdate(channel?)`
- RPC mapping: `sdk_checkForUpdate`
- Category: 07-upgrade

## 2. Input
- Input spec: `{ channel? }`

### 2.1 Field Rules
| Field | Rule |
|---|---|
| channel? | Allowed: stable / beta / canary. |
| channel | Allowed: stable / beta / canary. |

## 3. Output
- Output spec: `CoreUpdateCheckResult`

### 3.1 Output Field Rules
| Field | Rule |
|---|---|
| result | returns by `CoreUpdateCheckResult` semantics |

## 4. Referenced Types
### CoreUpdateCheckResult
| Field | Type |
|---|---|
| hasUpdate | boolean |
| channel | UpgradeChannel |
| packages | CorePackageUpdate[] |
| manifestUrl? | string |


## 5. SDK Example
```ts
const result = await client.sdkCheckForUpdate(
{
  "channel": "stable"
}
);
```

## 6. JSON-RPC Request Example
```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "sdk_checkForUpdate",
  "params": [
    {
      "channel": "stable"
    }
  ]
}
```

## 7. Success Response Example
```json
{
  "ok": true,
  "method": "sdkCheckForUpdate",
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