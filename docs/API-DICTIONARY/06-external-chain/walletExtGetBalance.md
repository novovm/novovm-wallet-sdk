# walletExtGetBalance

## 1. Method Overview
- SDK signature: `walletExtGetBalance(input)`
- RPC mapping: `wallet_ext_getBalance`
- Category: 06-external-chain

## 2. Input
- Input spec: `{ connector, chain, assetId, owner, standard?, tokenAddress? }`

### 2.1 Field Rules
| Field | Rule |
|---|---|
| connector | Allowed: evm / btc / solana / ton / tron. |
| chain | Chain identifier string. Example: mainnet / 1 / bitcoin-mainnet. |
| assetId | Asset identifier string. Example: NOVO / USDT / BTC. |
| owner | Asset owner address. |
| standard | Optional for EVM. Allowed: native / erc20. Default: native. |
| tokenAddress | Optional for EVM erc20. If omitted, router will resolve from `assetId` when possible (for example USDT on chain 1). |

## 3. Output
- Output spec: `{ amount, raw? }`

### 3.1 Output Field Rules
| Field | Rule |
|---|---|
| amount | String in smallest unit, integer semantics only. |
| raw | See [FIELD-DICTIONARY](../FIELD-DICTIONARY.md). |

## 4. Referenced Types
- No named type reference found in API spec text.

## 5. SDK Example
```ts
const result = await client.walletExtGetBalance(
{
  "connector": "evm",
  "chain": "1",
  "standard": "erc20",
  "assetId": "USDT",
  "owner": "0x1111111111111111111111111111111111111111"
}
);
```

## 6. JSON-RPC Request Example
```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "wallet_ext_getBalance",
  "params": [
    {
      "connector": "evm",
      "chain": "1",
      "standard": "erc20",
      "assetId": "USDT",
      "owner": "0x1111111111111111111111111111111111111111"
    }
  ]
}
```

## 7. Success Response Example
```json
{
  "ok": true,
  "method": "walletExtGetBalance",
  "result": {
    "amount": "546",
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
