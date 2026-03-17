# call

## 1. Method Overview
- SDK signature: `call(method, params?)`
- RPC mapping: passthrough
- Category: 00-core-client
- Note: Silent fast path.

## 2. Input
- Input spec: `string, unknown`

### 2.1 Field Rules
| Field | Rule |
|---|---|
| method | RPC method name. |
| params? | RPC params object or array. |

## 3. Output
- Output spec: `Promise<T>`

### 3.1 Output Field Rules
| Field | Rule |
|---|---|
| result | returns by `Promise<T>` semantics |

## 4. Referenced Types
- No named type reference found in API spec text.

## 5. SDK Example
```ts
const result = await client.call(
{
  "method": "eth_chainId",
  "params": null
}
);
```

## 6. JSON-RPC Request Example
- This method is SDK-composed or local-only and does not map to one concrete RPC endpoint.

## 7. Success Response Example
```json
{
  "ok": true,
  "method": "call",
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