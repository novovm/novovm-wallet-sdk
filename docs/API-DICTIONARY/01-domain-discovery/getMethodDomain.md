# getMethodDomain

## 1. Method Overview
- SDK signature: `getMethodDomain(method)`
- RPC mapping: `novovm_getMethodDomain`
- Category: 01-domain-discovery

## 2. Input
- Input spec: `{ method }`

### 2.1 Field Rules
| Field | Rule |
|---|---|
| method | RPC method name. |

## 3. Output
- Output spec: `MethodDomain`

### 3.1 Output Field Rules
| Field | Rule |
|---|---|
| result | returns by `MethodDomain` semantics |

## 4. Referenced Types
- No named type reference found in API spec text.

## 5. SDK Example
```ts
const result = await client.getMethodDomain(
{
  "method": "eth_chainId"
}
);
```

## 6. JSON-RPC Request Example
```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "novovm_getMethodDomain",
  "params": [
    {
      "method": "eth_chainId"
    }
  ]
}
```

## 7. Success Response Example
```json
{
  "ok": true,
  "method": "getMethodDomain",
  "result": "ok"
}
```

## 8. Error Codes
- Full list: [ERROR-CODE-DICTIONARY](../ERROR-CODE-DICTIONARY.md)

| Code | Meaning | Trigger | Advice |
|---|---|---|---|
| INVALID_PARAMS | Parameter validation failed | Missing required fields, invalid types, invalid values | Validate against method field rules |
| UPSTREAM_RPC_ERROR | Upstream RPC returned error | Node-side business or execution failure | Inspect upstream error payload and fix request |