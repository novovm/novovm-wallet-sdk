# web3003GetProposal

## 1. Method Overview
- SDK signature: `web3003GetProposal(proposalId)`
- RPC mapping: `web3003_getProposal`
- Category: 03-web300-dao

## 2. Input
- Input spec: `{ proposal_id }`

### 2.1 Field Rules
| Field | Rule |
|---|---|
| proposalId | Proposal id. |
| proposal_id | See [FIELD-DICTIONARY](../FIELD-DICTIONARY.md). |

## 3. Output
- Output spec: `unknown`

### 3.1 Output Field Rules
| Field | Rule |
|---|---|
| result | returns by `unknown` semantics |

## 4. Referenced Types
- No named type reference found in API spec text.

## 5. SDK Example
```ts
const result = await client.web3003GetProposal(
{
  "proposalId": "proposal_001",
  "proposal_id": "example_proposal_id"
}
);
```

## 6. JSON-RPC Request Example
```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "web3003_getProposal",
  "params": [
    {
      "proposal_id": "example_proposal_id"
    }
  ]
}
```

## 7. Success Response Example
```json
{
  "ok": true,
  "method": "web3003GetProposal",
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