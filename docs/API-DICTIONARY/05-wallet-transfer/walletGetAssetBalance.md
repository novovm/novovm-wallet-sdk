# walletGetAssetBalance

## 1. Method Overview
- SDK signature: `walletGetAssetBalance(input)`
- RPC mapping: `wallet_getAssetBalance`
- Category: 05-wallet-transfer

## 2. Input
- Input spec: `{ domain, chain, standard, assetId, owner }`

### 2.1 Field Rules
| Field | Rule |
|---|---|
| domain | Allowed: novovm_mainnet / evm_plugin / external_chain. |
| chain | Chain identifier string. Example: mainnet / 1 / bitcoin-mainnet. |
| standard | Allowed: web30 / web3001 / web3002 / native / erc20 / erc721 / erc1155. |
| assetId | Asset identifier string. Example: NOVO / USDT / BTC. |
| owner | Asset owner address. |

## 3. Output
- Output spec: `{ amount, displayAmount? }`

### 3.1 Output Field Rules
| Field | Rule |
|---|---|
| amount | String in smallest unit, integer semantics only. |
| displayAmount | See [FIELD-DICTIONARY](../FIELD-DICTIONARY.md). |

## 4. Referenced Types
- No named type reference found in API spec text.

## 5. SDK Example
```ts
const result = await client.walletGetAssetBalance(
{
  "domain": "external_chain",
  "chain": "bitcoin-mainnet",
  "standard": "native",
  "assetId": "BTC",
  "owner": "bc1qownerexample000000000000000000000000000"
}
);
```

## 6. JSON-RPC Request Example
```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "wallet_getAssetBalance",
  "params": [
    {
      "domain": "external_chain",
      "chain": "bitcoin-mainnet",
      "standard": "native",
      "assetId": "BTC",
      "owner": "bc1qownerexample000000000000000000000000000"
    }
  ]
}
```

## 7. Success Response Example
```json
{
  "ok": true,
  "method": "walletGetAssetBalance",
  "result": {
    "amount": "546",
    "displayAmount": "example_displayAmount"
  }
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