# walletSubmitAssetTransfer

## 1. Method Overview
- SDK signature: `walletSubmitAssetTransfer(input)`
- RPC mapping: `wallet_submitAssetTransfer`
- Category: 05-wallet-transfer

## 2. Input
- Input spec: `{ domain, chain, signedPayload }`

### 2.1 Field Rules
| Field | Rule |
|---|---|
| domain | Allowed: novovm_mainnet / evm_plugin / external_chain. |
| chain | Chain identifier string. Example: mainnet / 1 / bitcoin-mainnet. |
| signedPayload | Signed payload. EVM usually raw tx, BTC usually raw tx hex. |

## 3. Output
- Output spec: `TransferSubmitResult`

### 3.1 Output Field Rules
| Field | Rule |
|---|---|
| result | returns by `TransferSubmitResult` semantics |

## 4. Referenced Types
### TransferSubmitResult
| Field | Type |
|---|---|
| txHash? | string |
| status? | string |
| domain? | WalletDomainOrExternal |
| chain? | string |


## 5. SDK Example
```ts
const result = await client.walletSubmitAssetTransfer(
{
  "domain": "external_chain",
  "chain": "bitcoin-mainnet",
  "signedPayload": "020000000001..."
}
);
```

## 6. JSON-RPC Request Example
```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "wallet_submitAssetTransfer",
  "params": [
    {
      "domain": "external_chain",
      "chain": "bitcoin-mainnet",
      "signedPayload": "020000000001..."
    }
  ]
}
```

## 7. Success Response Example
```json
{
  "ok": true,
  "method": "walletSubmitAssetTransfer",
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