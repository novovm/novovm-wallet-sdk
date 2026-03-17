# NOVOVM Key SDK Lite Sign Intent V1（2026-03-17）

## 1. 目标
- 为硬件 Key 提供最小可审计签名协议。
- 统一 A 模式（离线扫码）与 B 模式（USB-C）输入输出格式。
- 保持与主钱包 SDK 的统一数据结构，避免双协议分叉。

## 2. 设计原则
- Key 端只做：校验、显示、签名、回传。
- Key 端不做：RPC、网络、路由、复杂 ABI 编解码、价格逻辑。
- 签名语义不得被改写（尤其 `chain_id/nonce/fee/payload_hash`）。

## 3. SignIntentV1

```json
{
  "version": "1",
  "intent_id": "uuid-or-hash",
  "domain": "novovm_mainnet|evm_plugin",
  "chain": "novovm-mainnet|evm:1|evm:11155111",
  "uca_id": "optional-uca-id",
  "from": "optional-sender-address",
  "to": "receiver-address-or-id",
  "amount": "string-amount",
  "asset": {
    "domain": "novovm_mainnet|evm_plugin",
    "chain": "evm:1",
    "standard": "web30|web3001|web3002|native|erc20|erc721|erc1155",
    "asset_id": "symbol-or-contract-address"
  },
  "nonce": "string-or-hex",
  "fee": {
    "gas_limit": "optional",
    "max_fee_per_gas": "optional",
    "max_priority_fee_per_gas": "optional"
  },
  "payload_hash": "0x...",
  "policy_hash": "0x...",
  "challenge": "anti-replay-random",
  "expires_at_ms": 0,
  "human_review": {
    "title": "Transfer",
    "lines": ["to: ...", "amount: ...", "fee: ..."]
  }
}
```

## 4. SignResultV1

```json
{
  "version": "1",
  "intent_id": "uuid-or-hash",
  "algorithm": "secp256k1|ed25519|mldsa",
  "signature": "0x...",
  "pubkey_hint": "optional",
  "device_id": "optional",
  "attestation": "optional",
  "signed_at_ms": 0
}
```

## 5. 错误码（Key 端）
- `INTENT_EXPIRED`
- `INTENT_REPLAY`
- `UNSUPPORTED_CHAIN_OR_ALGO`
- `REVIEW_REJECTED_BY_USER`
- `POLICY_MISMATCH`
- `SIGN_FAILED`

## 6. 通道绑定
- A（QR）：
  - `SignIntentV1` 可分片编码；
  - `SignResultV1` 可分片回传；
  - 必须包含 `intent_id` 和 `challenge`。
- B（USB-C）：
  - 帧级别也必须携带 `intent_id`，防串包；
  - 会话超时后必须重置 challenge。

## 7. 最小安全要求
- Key 端必须验证 `expires_at_ms` 与 `challenge`。
- Key 端必须展示 `to/amount/asset/fee` 人类可读字段。
- Key 端不得签名缺失 `payload_hash` 的请求。
- Key 端不得输出私钥或明文 seed。
