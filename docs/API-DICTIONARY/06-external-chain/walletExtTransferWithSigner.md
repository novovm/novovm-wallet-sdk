# walletExtTransferWithSigner

## 1. Method Overview
- SDK signature: `walletExtTransferWithSigner(input)`
- RPC mapping: composed
- Category: 06-external-chain

## 2. Input
- Input spec: `{ connector, chain, assetId, from, to, amount, signer, ... }`

### 2.1 Field Rules
| Field | Rule |
|---|---|
| connector | Allowed: evm / btc / solana / ton / tron. |
| chain | Chain identifier string. Example: mainnet / 1 / bitcoin-mainnet. |
| assetId | Asset identifier string. Example: NOVO / USDT / BTC. |
| from | Sender address. |
| to | Recipient address. |
| amount | String in smallest unit, integer semantics only. |
| signer | See [FIELD-DICTIONARY](../FIELD-DICTIONARY.md). |

## 3. Output
- Output spec: one-call result

### 3.1 Output Field Rules
| Field | Rule |
|---|---|
| result | returns by one-call result semantics |

## 4. Referenced Types
- No named type reference found in API spec text.

## 5. SDK Example
```ts
const result = await client.walletExtTransferWithSigner(
{
  "connector": "btc",
  "chain": "bitcoin-mainnet",
  "assetId": "BTC",
  "from": "bc1qfromexample0000000000000000000000000000",
  "to": "bc1qtoexample000000000000000000000000000000",
  "amount": "546",
  "signer": "example_signer"
}
);
```

## 6. JSON-RPC Request Example
- This method is SDK-composed or local-only and does not map to one concrete RPC endpoint.

## 7. Success Response Example
```json
{
  "ok": true,
  "method": "walletExtTransferWithSigner",
  "result": "ok"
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