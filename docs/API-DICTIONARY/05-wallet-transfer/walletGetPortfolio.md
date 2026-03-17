# walletGetPortfolio

## 1. Method Overview
- SDK signature: `walletGetPortfolio(input)`
- RPC mapping: `wallet_getPortfolio`
- Category: 05-wallet-transfer

## 2. Input
- Input spec: `{ ucaId?, walletAddress?, includeDomains? }`

### 2.1 Field Rules
| Field | Rule |
|---|---|
| ucaId | Unified account id. |
| walletAddress | Wallet address. |
| includeDomains | Domain list filter for portfolio. |

## 3. Output
- Output spec: `AssetPortfolio`

### 3.1 Output Field Rules
| Field | Rule |
|---|---|
| result | returns by `AssetPortfolio` semantics |

## 4. Referenced Types
### AssetPortfolio
| Field | Type |
|---|---|
| ucaId? | string |
| walletAddress? | string |
| balances | AssetBalance[] |
| totalUsdValue? | string |
| asOf? | string |


## 5. SDK Example
```ts
const result = await client.walletGetPortfolio(
{
  "ucaId": "uca_20260317_demo",
  "walletAddress": "0x2222222222222222222222222222222222222222",
  "includeDomains": "example_includeDomains"
}
);
```

## 6. JSON-RPC Request Example
```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "wallet_getPortfolio",
  "params": [
    {
      "ucaId": "uca_20260317_demo",
      "walletAddress": "0x2222222222222222222222222222222222222222",
      "includeDomains": "example_includeDomains"
    }
  ]
}
```

## 7. Success Response Example
```json
{
  "ok": true,
  "method": "walletGetPortfolio",
  "result": "ok"
}
```

## 8. Error Codes
- Full list: [ERROR-CODE-DICTIONARY](../ERROR-CODE-DICTIONARY.md)

| Code | Meaning | Trigger | Advice |
|---|---|---|---|
| INVALID_PARAMS | Parameter validation failed | Missing required fields, invalid types, invalid values | Validate against method field rules |
| SIGNATURE_INVALID | Invalid signature | Signed payload does not verify | Check signer path and signing key |
| INSUFFICIENT_BALANCE | Insufficient balance | Requested amount exceeds available balance | Reduce amount or refill balance |
| UPSTREAM_RPC_ERROR | Upstream RPC returned error | Node-side business or execution failure | Inspect upstream error payload and fix request |