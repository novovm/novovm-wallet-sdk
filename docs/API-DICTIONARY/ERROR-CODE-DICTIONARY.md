# ERROR-CODE-DICTIONARY

| Code | Meaning | Trigger | Advice |
|---|---|---|---|
| INVALID_PARAMS | Parameter validation failed | Missing required fields, invalid types, invalid values | Validate against method field rules |
| RPC_TIMEOUT | RPC timeout | Upstream timeout or network issue | Retry or increase timeout |
| UPSTREAM_RPC_ERROR | Upstream RPC returned error | Node-side business or execution failure | Inspect upstream error payload and fix request |
| CIRCUIT_OPEN | Client circuit breaker is open | Consecutive failures reached threshold | Wait for open-window or switch endpoint |
| UNSUPPORTED_CONNECTOR | Unsupported external connector | Unknown connector value | Use evm/btc/solana/ton/tron |
| INSUFFICIENT_BALANCE | Insufficient balance | Requested amount exceeds available balance | Reduce amount or refill balance |
| SIGNATURE_INVALID | Invalid signature | Signed payload does not verify | Check signer path and signing key |
| INTERNAL_ERROR | Internal SDK/runtime error | Unhandled internal failure | Collect context and retry, then upgrade/report if persistent |