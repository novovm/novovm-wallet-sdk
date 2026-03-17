# web3009BuildAtomicSwap

## 1. Method Overview
- SDK signature: `web3009BuildAtomicSwap(input)`
- RPC mapping: `web3009_buildAtomicSwap`
- Category: 04-web300-dex-price

## 2. Input
- Input spec: `{ ... }`

### 2.1 Field Rules
| Field | Rule |
|---|---|
| none | no input field |

## 3. Output
- Output spec: `unknown`

### 3.1 Output Field Rules
| Field | Rule |
|---|---|
| result | returns by `unknown` semantics |

## 4. Referenced Types
- No named type reference found in API spec text.

## 5. SDK Example
```ts
const result = await client.web3009BuildAtomicSwap();
```

## 6. JSON-RPC Request Example
```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "web3009_buildAtomicSwap",
  "params": []
}
```

## 7. Success Response Example
```json
{
  "ok": true,
  "method": "web3009BuildAtomicSwap",
  "result": "ok"
}
```

## 8. Error Codes
- Full list: [ERROR-CODE-DICTIONARY](../ERROR-CODE-DICTIONARY.md)

| Code | Meaning | Trigger | Advice |
|---|---|---|---|
| INVALID_PARAMS | Parameter validation failed | Missing required fields, invalid types, invalid values | Validate against method field rules |
| UPSTREAM_RPC_ERROR | Upstream RPC returned error | Node-side business or execution failure | Inspect upstream error payload and fix request |
| INSUFFICIENT_BALANCE | Insufficient balance | Requested amount exceeds available balance | Reduce amount or refill balance |