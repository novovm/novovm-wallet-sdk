# getDualTrackPrice

## 1. Method Overview
- SDK signature: `getDualTrackPrice(symbolOrPair)`
- RPC mapping: `novovm_getDualTrackPrice`
- Category: 04-web300-dex-price

## 2. Input
- Input spec: `{ symbol_or_pair }`

### 2.1 Field Rules
| Field | Rule |
|---|---|
| symbolOrPair | Single symbol or pair, e.g. BTC/USDT. |
| symbol_or_pair | See [FIELD-DICTIONARY](../FIELD-DICTIONARY.md). |

## 3. Output
- Output spec: `DualTrackPrice`

### 3.1 Output Field Rules
| Field | Rule |
|---|---|
| result | returns by `DualTrackPrice` semantics |

## 4. Referenced Types
### DualTrackPrice
| Field | Type |
|---|---|
| symbolOrPair | string |
| internalPrice | string |
| externalPrice? | string |
| spreadBps? | number |
| timestamp? | string |
| internalSource? | string |
| externalSource? | string |


## 5. SDK Example
```ts
const result = await client.getDualTrackPrice(
{
  "symbolOrPair": "BTC/USDT",
  "symbol_or_pair": "example_symbol_or_pair"
}
);
```

## 6. JSON-RPC Request Example
```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "novovm_getDualTrackPrice",
  "params": [
    {
      "symbol_or_pair": "example_symbol_or_pair"
    }
  ]
}
```

## 7. Success Response Example
```json
{
  "ok": true,
  "method": "getDualTrackPrice",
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