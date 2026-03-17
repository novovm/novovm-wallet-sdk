# web3009QuoteSwap

## 1. Method Overview
- SDK signature: `web3009QuoteSwap(input)`
- RPC mapping: `web3009_quoteSwap`
- Category: 04-web300-dex-price

## 2. Input
- Input spec: `{ poolId, tokenIn, tokenOut, amountIn, slippageBps? }`

### 2.1 Field Rules
| Field | Rule |
|---|---|
| poolId | Pool id. |
| tokenIn | Input token id. |
| tokenOut | Output token id. |
| amountIn | See [FIELD-DICTIONARY](../FIELD-DICTIONARY.md). |
| slippageBps | See [FIELD-DICTIONARY](../FIELD-DICTIONARY.md). |

## 3. Output
- Output spec: `DexSwapQuote`

### 3.1 Output Field Rules
| Field | Rule |
|---|---|
| result | returns by `DexSwapQuote` semantics |

## 4. Referenced Types
### DexSwapQuote
| Field | Type |
|---|---|
| amountIn | string |
| amountOut | string |
| minAmountOut? | string |
| route? | unknown |
| priceImpactBps? | number |


## 5. SDK Example
```ts
const result = await client.web3009QuoteSwap(
{
  "poolId": "pool_btc_usdt_001",
  "tokenIn": "BTC",
  "tokenOut": "USDT",
  "amountIn": "example_amountIn",
  "slippageBps": "example_slippageBps"
}
);
```

## 6. JSON-RPC Request Example
```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "web3009_quoteSwap",
  "params": [
    {
      "poolId": "pool_btc_usdt_001",
      "tokenIn": "BTC",
      "tokenOut": "USDT",
      "amountIn": "example_amountIn",
      "slippageBps": "example_slippageBps"
    }
  ]
}
```

## 7. Success Response Example
```json
{
  "ok": true,
  "method": "web3009QuoteSwap",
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