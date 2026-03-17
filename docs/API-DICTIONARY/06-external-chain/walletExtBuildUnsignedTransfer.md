# walletExtBuildUnsignedTransfer

## 1. Method Overview
- SDK signature: `walletExtBuildUnsignedTransfer(input)`
- RPC mapping: `wallet_ext_buildUnsignedTransfer`
- Category: 06-external-chain

## 2. Input
- Input spec: `{ connector, chain, assetId, from, to, amount }`

### 2.1 Field Rules
| Field | Rule |
|---|---|
| connector | Allowed: evm / btc / solana / ton / tron. |
| chain | Chain identifier string. Example: mainnet / 1 / bitcoin-mainnet. |
| assetId | Asset identifier string. Example: NOVO / USDT / BTC. |
| from | Sender address. |
| to | Recipient address. |
| amount | String in smallest unit, integer semantics only. |

## 3. Output
- Output spec: `{ unsignedPayload, signIntentId?, payloadFormat?, raw? }`

### 3.1 Output Field Rules
| Field | Rule |
|---|---|
| unsignedPayload | Unsigned payload. |
| signIntentId | Sign intent id. |
| payloadFormat | See [FIELD-DICTIONARY](../FIELD-DICTIONARY.md). |
| raw | See [FIELD-DICTIONARY](../FIELD-DICTIONARY.md). |

## 4. Referenced Types
- No named type reference found in API spec text.

## 5. SDK Example
```ts
const result = await client.walletExtBuildUnsignedTransfer(
{
  "connector": "btc",
  "chain": "bitcoin-mainnet",
  "assetId": "BTC",
  "from": "bc1qfromexample0000000000000000000000000000",
  "to": "bc1qtoexample000000000000000000000000000000",
  "amount": "546"
}
);
```

## 6. JSON-RPC Request Example
```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "wallet_ext_buildUnsignedTransfer",
  "params": [
    {
      "connector": "btc",
      "chain": "bitcoin-mainnet",
      "assetId": "BTC",
      "from": "bc1qfromexample0000000000000000000000000000",
      "to": "bc1qtoexample000000000000000000000000000000",
      "amount": "546"
    }
  ]
}
```

## 7. Success Response Example
```json
{
  "ok": true,
  "method": "walletExtBuildUnsignedTransfer",
  "result": {
    "unsignedPayload": "cHNidP8BA...",
    "signIntentId": "intent_20260317_0001",
    "payloadFormat": "example_payloadFormat",
    "raw": "example_raw"
  }
}
```

## 8. Error Codes
- Full list: [ERROR-CODE-DICTIONARY](../ERROR-CODE-DICTIONARY.md)

| Code | Meaning | Trigger | Advice |
|---|---|---|---|
| INVALID_PARAMS | Parameter validation failed | Missing required fields, invalid types, invalid values | Validate against method field rules |
| UNSUPPORTED_CONNECTOR | Unsupported external connector | Unknown connector value | Use evm/btc/solana/ton/tron |
| UPSTREAM_RPC_ERROR | Upstream RPC returned error | Node-side business or execution failure | Inspect upstream error payload and fix request |
| RPC_TIMEOUT | RPC timeout | Upstream timeout or network issue | Retry or increase timeout |