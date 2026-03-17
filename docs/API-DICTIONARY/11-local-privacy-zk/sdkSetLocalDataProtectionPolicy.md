# sdkSetLocalDataProtectionPolicy

## 1. Method Overview
- SDK signature: sdkSetLocalDataProtectionPolicy(input)
- RPC mapping: sdk_setLocalDataProtectionPolicy
- Category: 11-local-privacy-zk
- Note: Added from section-12 bullet list.

## 2. Input
- Input spec: object

### 2.1 Field Rules
| Field | Rule |
|---|---|
| none | no input field |

## 3. Output
- Output spec: unknown

### 3.1 Output Field Rules
| Field | Rule |
|---|---|
| result | returns by unknown semantics |

## 4. Referenced Types
- No named type reference found in API spec text.

## 5. SDK Example
```ts
const result = await client.sdkSetLocalDataProtectionPolicy();
```

## 6. JSON-RPC Request Example
```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "sdk_setLocalDataProtectionPolicy",
  "params": []
}
```

## 7. Success Response Example
```json
{
  "ok": true,
  "method": "sdkSetLocalDataProtectionPolicy",
  "result": "ok"
}
```

## 8. Error Codes
- Full list: [ERROR-CODE-DICTIONARY](../ERROR-CODE-DICTIONARY.md)

| Code | Meaning | Trigger | Advice |
|---|---|---|---|
| INVALID_PARAMS | Parameter validation failed | Missing required fields, invalid types, invalid values | Validate against method field rules |
| INTERNAL_ERROR | Internal SDK/runtime error | Unhandled internal failure | Collect context and retry, then upgrade/report if persistent |