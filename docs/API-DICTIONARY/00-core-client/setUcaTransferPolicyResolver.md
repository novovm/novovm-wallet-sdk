# setUcaTransferPolicyResolver

## 1. Method Overview
- SDK signature: `setUcaTransferPolicyResolver(resolver?)`
- RPC mapping: -
- Category: 00-core-client
- Note: Pre-signing policy gate for UCA transfers.

## 2. Input
- Input spec: `resolver \| undefined`

### 2.1 Field Rules
| Field | Rule |
|---|---|
| resolver? | Policy resolver function. |
| resolver | Policy resolver function. |

## 3. Output
- Output spec: `void`

### 3.1 Output Field Rules
| Field | Rule |
|---|---|
| result | returns by `void` semantics |

## 4. Referenced Types
- No named type reference found in API spec text.

## 5. SDK Example
```ts
const result = await client.setUcaTransferPolicyResolver(
{
  "resolver": "example_resolver"
}
);
```

## 6. JSON-RPC Request Example
- This method is SDK-composed or local-only and does not map to one concrete RPC endpoint.

## 7. Success Response Example
```json
{
  "ok": true,
  "method": "setUcaTransferPolicyResolver",
  "result": "ok"
}
```

## 8. Error Codes
- Full list: [ERROR-CODE-DICTIONARY](../ERROR-CODE-DICTIONARY.md)

| Code | Meaning | Trigger | Advice |
|---|---|---|---|
| INVALID_PARAMS | Parameter validation failed | Missing required fields, invalid types, invalid values | Validate against method field rules |
| RPC_TIMEOUT | RPC timeout | Upstream timeout or network issue | Retry or increase timeout |
| UPSTREAM_RPC_ERROR | Upstream RPC returned error | Node-side business or execution failure | Inspect upstream error payload and fix request |
| CIRCUIT_OPEN | Client circuit breaker is open | Consecutive failures reached threshold | Wait for open-window or switch endpoint |