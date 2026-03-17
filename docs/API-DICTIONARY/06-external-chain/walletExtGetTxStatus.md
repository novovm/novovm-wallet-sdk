# walletExtGetTxStatus

## 1. Method Overview
- SDK signature: `walletExtGetTxStatus(input)`
- RPC mapping: `wallet_ext_getTxStatus`
- Category: 06-external-chain

## 2. Input
- Input spec: `{ connector, chain, txHash }`

### 2.1 Field Rules
| Field | Rule |
|---|---|
| connector | Allowed: evm / btc / solana / ton / tron. |
| chain | Chain identifier string. Example: mainnet / 1 / bitcoin-mainnet. |
| txHash | Transaction hash. |

## 3. Output
- Output spec: `{ status, receipt?, txHash?, raw? }`

### 3.1 Output Field Rules
| Field | Rule |
|---|---|
| status | See [FIELD-DICTIONARY](../FIELD-DICTIONARY.md). |
| receipt | See [FIELD-DICTIONARY](../FIELD-DICTIONARY.md). |
| txHash | Transaction hash. |
| raw | See [FIELD-DICTIONARY](../FIELD-DICTIONARY.md). |

## 4. Referenced Types
- No named type reference found in API spec text.

## 5. SDK Example
```ts
const result = await client.walletExtGetTxStatus(
{
  "connector": "btc",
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
  "method": "wallet_ext_getTxStatus",
  "params": [
    {
      "connector": "btc",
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
  "method": "walletExtGetTxStatus",
  "result": {
    "status": "example_status",
    "receipt": "example_receipt",
    "txHash": "0xabc123abc123abc123abc123abc123abc123abc123abc123abc123abc123abcd",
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