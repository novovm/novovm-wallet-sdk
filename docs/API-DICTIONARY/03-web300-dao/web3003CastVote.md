# web3003CastVote

## 1. Method Overview
- SDK signature: `web3003CastVote(input)`
- RPC mapping: `web3003_castVote`
- Category: 03-web300-dao

## 2. Input
- Input spec: `{ proposalId, voter, vote, weight? }`

### 2.1 Field Rules
| Field | Rule |
|---|---|
| proposalId | Proposal id. |
| voter | See [FIELD-DICTIONARY](../FIELD-DICTIONARY.md). |
| vote | See [FIELD-DICTIONARY](../FIELD-DICTIONARY.md). |
| weight | See [FIELD-DICTIONARY](../FIELD-DICTIONARY.md). |

## 3. Output
- Output spec: `DaoVoteReceipt`

### 3.1 Output Field Rules
| Field | Rule |
|---|---|
| result | returns by `DaoVoteReceipt` semantics |

## 4. Referenced Types
### DaoVoteReceipt
| Field | Type |
|---|---|
| proposalId | string |
| voter | string |
| vote | "for" | "against" | "abstain" | string |
| txHash? | string |


## 5. SDK Example
```ts
const result = await client.web3003CastVote(
{
  "proposalId": "proposal_001",
  "voter": "example_voter",
  "vote": "example_vote",
  "weight": "example_weight"
}
);
```

## 6. JSON-RPC Request Example
```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "web3003_castVote",
  "params": [
    {
      "proposalId": "proposal_001",
      "voter": "example_voter",
      "vote": "example_vote",
      "weight": "example_weight"
    }
  ]
}
```

## 7. Success Response Example
```json
{
  "ok": true,
  "method": "web3003CastVote",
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