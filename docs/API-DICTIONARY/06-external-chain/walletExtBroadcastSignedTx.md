# walletExtBroadcastSignedTx

## 1. Method Overview
- SDK signature: `walletExtBroadcastSignedTx(input)`
- RPC mapping: `wallet_ext_broadcastSignedTx`
- Category: 06-external-chain

## 2. Input
- Input spec: `{ connector, chain, signedPayload }`

### 2.1 Field Rules
| Field | Rule |
|---|---|
| connector | Allowed: evm / btc / solana / ton / tron. |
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
const result = await client.walletExtBroadcastSignedTx(
{
  "connector": "btc",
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
  "method": "wallet_ext_broadcastSignedTx",
  "params": [
    {
      "connector": "btc",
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
  "method": "walletExtBroadcastSignedTx",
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