# web3009ExecuteAtomicSwap

## 1. Method Overview
- SDK signature: `web3009ExecuteAtomicSwap(input)`
- RPC mapping: `web3009_executeAtomicSwap`
- Category: 04-web300-dex-price

## 2. Input
- Input spec: `{ signedIntent, broadcast? }`

### 2.1 Field Rules
| Field | Rule |
|---|---|
| signedIntent | Signed intent object or encoded string. |
| broadcast | Boolean broadcast flag. |

## 3. Output
- Output spec: `{ txHash?, intentId?, status? }`

### 3.1 Output Field Rules
| Field | Rule |
|---|---|
| txHash | Transaction hash. |
| intentId | See [FIELD-DICTIONARY](../FIELD-DICTIONARY.md). |
| status | See [FIELD-DICTIONARY](../FIELD-DICTIONARY.md). |

## 4. Referenced Types
- No named type reference found in API spec text.

## 5. SDK Example
```ts
const result = await client.web3009ExecuteAtomicSwap(
{
  "signedIntent": "example_signedIntent",
  "broadcast": "example_broadcast"
}
);
```

## 6. JSON-RPC Request Example
```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "web3009_executeAtomicSwap",
  "params": [
    {
      "signedIntent": "example_signedIntent",
      "broadcast": "example_broadcast"
    }
  ]
}
```

## 7. Success Response Example
```json
{
  "ok": true,
  "method": "web3009ExecuteAtomicSwap",
  "result": {
    "txHash": "0xabc123abc123abc123abc123abc123abc123abc123abc123abc123abc123abcd",
    "intentId": "example_intentId",
    "status": "example_status"
  }
}
```

## 8. Error Codes
- Full list: [ERROR-CODE-DICTIONARY](../ERROR-CODE-DICTIONARY.md)

| Code | Meaning | Trigger | Advice |
|---|---|---|---|
| INVALID_PARAMS | Parameter validation failed | Missing required fields, invalid types, invalid values | Validate against method field rules |
| UPSTREAM_RPC_ERROR | Upstream RPC returned error | Node-side business or execution failure | Inspect upstream error payload and fix request |
| INSUFFICIENT_BALANCE | Insufficient balance | Requested amount exceeds available balance | Reduce amount or refill balance |