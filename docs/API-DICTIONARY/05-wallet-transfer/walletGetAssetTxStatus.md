# walletGetAssetTxStatus

## 1. Method Overview
- SDK signature: `walletGetAssetTxStatus(input)`
- RPC mapping: `wallet_getAssetTxStatus`
- Category: 05-wallet-transfer

## 2. Input
- Input spec: `{ domain, chain, txHash }`

### 2.1 Field Rules
| Field | Rule |
|---|---|
| domain | Allowed: novovm_mainnet / evm_plugin / external_chain. |
| chain | Chain identifier string. Example: mainnet / 1 / bitcoin-mainnet. |
| txHash | Transaction hash. |

## 3. Output
- Output spec: `{ status, receipt? }`

### 3.1 Output Field Rules
| Field | Rule |
|---|---|
| status | See [FIELD-DICTIONARY](../FIELD-DICTIONARY.md). |
| receipt | See [FIELD-DICTIONARY](../FIELD-DICTIONARY.md). |

## 4. Referenced Types
- No named type reference found in API spec text.

## 5. SDK Example
```ts
const result = await client.walletGetAssetTxStatus(
{
  "domain": "external_chain",
  "chain": "bitcoin-mainnet",
  "txHash": "0xabc123abc123abc123abc123abc123abc123abc123abc123abc123abc123abcd"
}
);
```

## 6. JSON-RPC Request Example
```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "wallet_getAssetTxStatus",
  "params": [
    {
      "domain": "external_chain",
      "chain": "bitcoin-mainnet",
      "txHash": "0xabc123abc123abc123abc123abc123abc123abc123abc123abc123abc123abcd"
    }
  ]
}
```

## 7. Success Response Example
```json
{
  "ok": true,
  "method": "walletGetAssetTxStatus",
  "result": {
    "status": "example_status",
    "receipt": "example_receipt"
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