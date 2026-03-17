# walletBuildAssetTransfer

## 1. Method Overview
- SDK signature: `walletBuildAssetTransfer(input)`
- RPC mapping: `wallet_buildAssetTransfer`
- Category: 05-wallet-transfer

## 2. Input
- Input spec: `AssetTransferInput`

### 2.1 Field Rules
| Field | Rule |
|---|---|
| none | no input field |

## 3. Output
- Output spec: `BuiltTransfer`

### 3.1 Output Field Rules
| Field | Rule |
|---|---|
| result | returns by `BuiltTransfer` semantics |

## 4. Referenced Types
### AssetTransferInput
| Field | Type |
|---|---|
| domain | WalletDomainOrExternal |
| chain | string |
| standard | AssetStandard |
| assetId | string |
| from | string |
| to | string |
| amount | string |
| memo? | string |
| gasPolicy? | object |

### BuiltTransfer
| Field | Type |
|---|---|
| domain | WalletDomainOrExternal |
| chain | string |
| unsignedPayload | string |
| signIntentId? | string |


## 5. SDK Example
```ts
const result = await client.walletBuildAssetTransfer();
```

## 6. JSON-RPC Request Example
```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "wallet_buildAssetTransfer",
  "params": []
}
```

## 7. Success Response Example
```json
{
  "ok": true,
  "method": "walletBuildAssetTransfer",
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