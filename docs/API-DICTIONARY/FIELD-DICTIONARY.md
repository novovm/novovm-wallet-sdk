# FIELD-DICTIONARY

| Field | Rule |
|---|---|
| signerMode | Allowed: airgap_qr / usb_c / local. |
| to | Recipient address. |
| tokenOut | Output token id. |
| transport | In-process RPC transport. |
| kycMode | Allowed: none / basic / enhanced. |
| chain | Chain identifier string. Example: mainnet / 1 / bitcoin-mainnet. |
| txHash | Transaction hash. |
| assetId | Asset identifier string. Example: NOVO / USDT / BTC. |
| signIntentId | Sign intent id. |
| keyId | Key id. |
| symbolOrPair | Single symbol or pair, e.g. BTC/USDT. |
| proofBundle | ZK proof bundle. |
| packageNames | Package name list. |
| ucaId | Unified account id. |
| method | RPC method name. |
| proofType | Allowed: bulletproof / groth16 / ringct. |
| userId | User id. |
| router | External asset router. |
| plainText | Plaintext content. |
| tokenIn | Input token id. |
| connector | Allowed: evm / btc / solana / ton / tron. |
| domain | Allowed: novovm_mainnet / evm_plugin / external_chain. |
| includeDomains | Domain list filter for portfolio. |
| channel | Allowed: stable / beta / canary. |
| waitForFinal | Boolean. Poll for final status. |
| mgr | Manager instance. |
| unsignedPayload | Unsigned payload. |
| input | Composite input object. |
| oldPassword | Old password. |
| walletAddress | Wallet address. |
| resolver | Policy resolver function. |
| proposalId | Proposal id. |
| requests | Batch request array. |
| dataId | Local data id. |
| standard | Allowed: web30 / web3001 / web3002 / native / erc20 / erc721 / erc1155. |
| poolId | Pool id. |
| offlineBundlePath | Offline bundle path. |
| newPassword | New password. |
| params | RPC params object or array. |
| owner | Asset owner address. |
| cipherText | Ciphertext content. |
| from | Sender address. |
| amount | String in smallest unit, integer semantics only. |
| tokenAddress | Optional EVM token contract address (`0x...`) for ERC20 mode. |
| password | Required in local mode for key/local-security operations. |
| nonce | Nonce. |
| broadcast | Boolean broadcast flag. |
| signedIntent | Signed intent object or encoded string. |
| signedPayload | Signed payload. EVM usually raw tx, BTC usually raw tx hex. |
| options | Client options. |
