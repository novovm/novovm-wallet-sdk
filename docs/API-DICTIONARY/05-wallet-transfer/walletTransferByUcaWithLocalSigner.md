# walletTransferByUcaWithLocalSigner

## 1. Method Overview
- SDK signature: `walletTransferByUcaWithLocalSigner(input)`
- RPC mapping: composed
- Category: 05-wallet-transfer

## 2. Input
- Input spec: `{ ucaId, domain, chain, standard, assetId, to, amount, password, ... }`

### 2.1 Field Rules
| Field | Rule |
|---|---|
| ucaId | Unified account id. |
| domain | Allowed: novovm_mainnet / evm_plugin / external_chain. |
| chain | Chain identifier string. Example: mainnet / 1 / bitcoin-mainnet. |
| standard | Allowed: web30 / web3001 / web3002 / native / erc20 / erc721 / erc1155. |
| assetId | Asset identifier string. Example: NOVO / USDT / BTC. |
| to | Recipient address. |
| amount | String in smallest unit, integer semantics only. |
| password | Required in local mode for key/local-security operations. |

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
const result = await client.walletTransferByUcaWithLocalSigner(
{
  "ucaId": "uca_20260317_demo",
  "domain": "external_chain",
  "chain": "bitcoin-mainnet",
  "standard": "native",
  "assetId": "BTC",
  "to": "bc1qtoexample000000000000000000000000000000",
  "amount": "546",
  "password": "Passw0rd!Example"
}
);
```

## 6. JSON-RPC Request Example
- This method is SDK-composed or local-only and does not map to one concrete RPC endpoint.

## 7. Success Response Example
```json
{
  "ok": true,
  "method": "walletTransferByUcaWithLocalSigner",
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