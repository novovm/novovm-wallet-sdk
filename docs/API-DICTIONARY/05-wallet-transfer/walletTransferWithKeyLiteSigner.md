# walletTransferWithKeyLiteSigner

## 1. Method Overview
- SDK signature: `walletTransferWithKeyLiteSigner(input)`
- RPC mapping: composed
- Category: 05-wallet-transfer

## 2. Input
- Input spec: `{ transfer, liteSigner, signerMode?, ... }`

### 2.1 Field Rules
| Field | Rule |
|---|---|
| transfer | See [FIELD-DICTIONARY](../FIELD-DICTIONARY.md). |
| liteSigner | See [FIELD-DICTIONARY](../FIELD-DICTIONARY.md). |
| signerMode | Allowed: airgap_qr / usb_c / local. |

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
const result = await client.walletTransferWithKeyLiteSigner(
{
  "transfer": "example_transfer",
  "liteSigner": "example_liteSigner",
  "signerMode": "usb_c"
}
);
```

## 6. JSON-RPC Request Example
- This method is SDK-composed or local-only and does not map to one concrete RPC endpoint.

## 7. Success Response Example
```json
{
  "ok": true,
  "method": "walletTransferWithKeyLiteSigner",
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