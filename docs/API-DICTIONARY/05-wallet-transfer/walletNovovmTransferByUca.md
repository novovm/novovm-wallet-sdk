# walletNovovmTransferByUca

## 1. Method Overview
- SDK signature: `walletNovovmTransferByUca(input)`
- RPC mapping: composed
- Category: 05-wallet-transfer

## 2. Input
- Input spec: same as above (`domain` fixed to mainnet)

### 2.1 Field Rules
| Field | Rule |
|---|---|
| domain | Allowed: novovm_mainnet / evm_plugin / external_chain. |
| fixed | See [FIELD-DICTIONARY](../FIELD-DICTIONARY.md). |
| to | Recipient address. |
| mainnet | See [FIELD-DICTIONARY](../FIELD-DICTIONARY.md). |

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
const result = await client.walletNovovmTransferByUca(
{
  "domain": "external_chain",
  "fixed": "example_fixed",
  "to": "bc1qtoexample000000000000000000000000000000",
  "mainnet": "example_mainnet"
}
);
```

## 6. JSON-RPC Request Example
- This method is SDK-composed or local-only and does not map to one concrete RPC endpoint.

## 7. Success Response Example
```json
{
  "ok": true,
  "method": "walletNovovmTransferByUca",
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