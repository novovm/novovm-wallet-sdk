# ethSendRawTransaction

## 1. Method Overview
- SDK signature: `ethSendRawTransaction(rawTx)`
- RPC mapping: `eth_sendRawTransaction`
- Category: 02-evm-plugin

## 2. Input
- Input spec: `[rawTx]`

### 2.1 Field Rules
| Field | Rule |
|---|---|
| rawTx | See [FIELD-DICTIONARY](../FIELD-DICTIONARY.md). |

## 3. Output
- Output spec: `string`

### 3.1 Output Field Rules
| Field | Rule |
|---|---|
| result | returns by `string` semantics |

## 4. Referenced Types
- No named type reference found in API spec text.

## 5. SDK Example
```ts
const result = await client.ethSendRawTransaction(
{
  "rawTx": "example_rawTx"
}
);
```

## 6. JSON-RPC Request Example
```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "eth_sendRawTransaction",
  "params": [
    {
      "rawTx": "example_rawTx"
    }
  ]
}
```

## 7. Success Response Example
```json
{
  "ok": true,
  "method": "ethSendRawTransaction",
  "result": "example_string_result"
}
```

## 8. Error Codes
- Full list: [ERROR-CODE-DICTIONARY](../ERROR-CODE-DICTIONARY.md)

| Code | Meaning | Trigger | Advice |
|---|---|---|---|
| INVALID_PARAMS | Parameter validation failed | Missing required fields, invalid types, invalid values | Validate against method field rules |
| UPSTREAM_RPC_ERROR | Upstream RPC returned error | Node-side business or execution failure | Inspect upstream error payload and fix request |
| SIGNATURE_INVALID | Invalid signature | Signed payload does not verify | Check signer path and signing key |
| INSUFFICIENT_BALANCE | Insufficient balance | Requested amount exceeds available balance | Reduce amount or refill balance |