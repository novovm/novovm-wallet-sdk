# web3003ListProposals

## 1. Method Overview
- SDK signature: `web3003ListProposals(input?)`
- RPC mapping: `web3003_listProposals`
- Category: 03-web300-dao

## 2. Input
- Input spec: `{ status?, limit?, cursor? }`

### 2.1 Field Rules
| Field | Rule |
|---|---|
| status | See [FIELD-DICTIONARY](../FIELD-DICTIONARY.md). |
| limit | See [FIELD-DICTIONARY](../FIELD-DICTIONARY.md). |
| cursor | See [FIELD-DICTIONARY](../FIELD-DICTIONARY.md). |

## 3. Output
- Output spec: `DaoProposalSummary[]`

### 3.1 Output Field Rules
| Field | Rule |
|---|---|
| result | returns by `DaoProposalSummary[]` semantics |

## 4. Referenced Types
### DaoProposalSummary
| Field | Type |
|---|---|
| proposalId | string |
| title? | string |
| status? | string |
| startTime? | string |
| endTime? | string |


## 5. SDK Example
```ts
const result = await client.web3003ListProposals(
{
  "status": "example_status",
  "limit": "example_limit",
  "cursor": "example_cursor"
}
);
```

## 6. JSON-RPC Request Example
```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "web3003_listProposals",
  "params": [
    {
      "status": "example_status",
      "limit": "example_limit",
      "cursor": "example_cursor"
    }
  ]
}
```

## 7. Success Response Example
```json
{
  "ok": true,
  "method": "web3003ListProposals",
  "result": "ok"
}
```

## 8. Error Codes
- Full list: [ERROR-CODE-DICTIONARY](../ERROR-CODE-DICTIONARY.md)

| Code | Meaning | Trigger | Advice |
|---|---|---|---|
| INVALID_PARAMS | Parameter validation failed | Missing required fields, invalid types, invalid values | Validate against method field rules |
| UPSTREAM_RPC_ERROR | Upstream RPC returned error | Node-side business or execution failure | Inspect upstream error payload and fix request |
| INSUFFICIENT_BALANCE | Insufficient balance | Requested amount exceeds available balance | Reduce amount or refill balance |