export type LiteDomain = "novovm_mainnet" | "evm_plugin";

export type LiteAssetStandard =
  | "web30"
  | "web3001"
  | "web3002"
  | "native"
  | "erc20"
  | "erc721"
  | "erc1155";

export interface LiteAssetRef {
  domain: LiteDomain;
  chain: string;
  standard: LiteAssetStandard;
  assetId: string;
}

export interface SignIntentV1 {
  version: "1";
  intentId: string;
  domain: LiteDomain;
  chain: string;
  ucaId?: string;
  from?: string;
  to: string;
  amount: string;
  asset: LiteAssetRef;
  nonce: string;
  fee?: {
    gasLimit?: string;
    maxFeePerGas?: string;
    maxPriorityFeePerGas?: string;
  };
  payloadHash: string;
  policyHash: string;
  challenge: string;
  expiresAtMs: number;
  humanReview?: {
    title?: string;
    lines?: string[];
  };
}

export interface SignResultV1 {
  version: "1";
  intentId: string;
  algorithm: "secp256k1" | "ed25519" | "mldsa" | string;
  signature: string;
  pubkeyHint?: string;
  deviceId?: string;
  attestation?: string;
  signedAtMs: number;
}

export type LiteVerifyError =
  | "INTENT_EXPIRED"
  | "INTENT_REPLAY"
  | "UNSUPPORTED_CHAIN_OR_ALGO"
  | "POLICY_MISMATCH"
  | "INVALID_PAYLOAD";
