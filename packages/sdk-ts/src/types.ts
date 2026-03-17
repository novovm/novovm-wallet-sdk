export type JsonRpcId = number | string | null;

export interface JsonRpcRequest {
  jsonrpc: "2.0";
  id: JsonRpcId;
  method: string;
  params?: unknown;
}

export interface JsonRpcError {
  code: number;
  message: string;
  data?: unknown;
}

export interface JsonRpcResponse<T = unknown> {
  jsonrpc: "2.0";
  id: JsonRpcId;
  result?: T;
  error?: JsonRpcError;
}

export type MethodDomain = "novovm_mainnet" | "evm_plugin" | "unknown";

export type WalletDomain = "novovm_mainnet" | "evm_plugin";

export type WalletDomainOrExternal = WalletDomain | "external_chain";

export type AssetStandard =
  | "web30"
  | "web3001"
  | "web3002"
  | "native"
  | "erc20"
  | "erc721"
  | "erc1155";

export interface AssetRef {
  domain: WalletDomainOrExternal;
  chain: string;
  standard: AssetStandard;
  assetId: string;
}

export interface AssetBalance {
  asset: AssetRef;
  amount: string;
  displayAmount?: string;
  decimals?: number;
  symbol?: string;
  usdValue?: string;
}

export interface AssetPortfolio {
  ucaId?: string;
  walletAddress?: string;
  balances: AssetBalance[];
  totalUsdValue?: string;
  asOf?: string;
}

export interface AssetTransferInput {
  domain: WalletDomainOrExternal;
  chain: string;
  standard: AssetStandard;
  assetId: string;
  from: string;
  to: string;
  amount: string;
  memo?: string;
  gasPolicy?: {
    maxFeePerGas?: string;
    maxPriorityFeePerGas?: string;
    gasLimit?: string;
  };
}

export interface BuiltTransfer {
  domain: WalletDomainOrExternal;
  chain: string;
  unsignedPayload: string;
  signIntentId?: string;
}

export interface TransferSubmitResult {
  txHash?: string;
  status?: string;
  domain?: WalletDomainOrExternal;
  chain?: string;
}

export type SignerMode = "airgap_qr" | "usb_c" | "local";

export interface TransferSignRequest {
  domain: WalletDomainOrExternal;
  chain: string;
  unsignedPayload: string;
  signIntentId?: string;
  transfer?: AssetTransferInput;
}

export interface TransferSignResult {
  signedPayload: string;
  signerMode?: SignerMode;
  signature?: string;
  signMeta?: Record<string, unknown>;
}

export interface TransferIntentSigner {
  signTransfer(input: TransferSignRequest): Promise<TransferSignResult> | TransferSignResult;
}

export type UpgradeChannel = "stable" | "beta" | "canary";

export interface CoreUpgradePolicy {
  autoUpgradeEnabled: boolean;
  channel: UpgradeChannel;
  allowMajorUpgrade: boolean;
  offlineBundleOnly: boolean;
  pinnedVersion?: string;
}

export interface CorePackageUpdate {
  name: string;
  version: string;
  semverLevel: "patch" | "minor" | "major";
}

export interface CoreUpdateCheckResult {
  hasUpdate: boolean;
  channel: UpgradeChannel;
  packages: CorePackageUpdate[];
  manifestUrl?: string;
}

export type KycMode = "none" | "basic" | "enhanced";

export interface UserRegisterInput {
  ucaId?: string;
  username?: string;
  displayName?: string;
  email?: string;
  phone?: string;
  password: string;
  locale?: string;
  kycMode?: KycMode;
}

export interface UserProfile {
  userId: string;
  ucaId?: string;
  username?: string;
  displayName?: string;
  email?: string;
  phone?: string;
  avatarUrl?: string;
  locale?: string;
  kycMode: KycMode;
  kycStatus?: "none" | "pending" | "verified" | "rejected";
  updatedAt?: string;
}

export interface UserUpdateProfileInput {
  userId: string;
  displayName?: string;
  email?: string;
  phone?: string;
  avatarUrl?: string;
  locale?: string;
}

export interface UserChangePasswordInput {
  userId: string;
  oldPassword: string;
  newPassword: string;
  reencryptLocalData?: boolean;
}

export type LocalDataPrivacyMode = "aead" | "privacy_commitment" | "privacy_zk";

export interface LocalDataProtectionPolicy {
  mode: LocalDataPrivacyMode;
  kdf: {
    algorithm: "argon2id" | "scrypt";
    memoryKb?: number;
    timeCost?: number;
    parallelism?: number;
  };
  deviceBinding?: boolean;
  aoemPreferred?: boolean;
  zkProofType?: "none" | "bulletproof" | "groth16" | "ringct";
}

export interface LocalDataSeal {
  dataId: string;
  commitment?: string;
  cipherHash: string;
  policyVersion?: string;
}

export interface LocalDataProtectResult {
  dataId: string;
  cipherText: string;
  nonce: string;
  tag?: string;
  seal?: LocalDataSeal;
}

export interface LocalDataRecoverResult {
  dataId: string;
  plainText: string;
}

export interface ZkProofBundle {
  proofType: string;
  proof: string;
  publicInputsHash?: string;
}

export type LocalZkProofType = "bulletproof" | "ringct" | "groth16";

export interface AoemCapabilityMap {
  bulletproof: boolean;
  ringct: boolean;
  groth16: boolean;
}

export interface AoemGenerateProofInput {
  proofType: LocalZkProofType;
  userId: string;
  dataId: string;
  challenge: string;
  commitment: string;
  publicInputsHash: string;
}

export interface AoemProofProvider {
  getCapabilities?: () => Promise<AoemCapabilityMap> | AoemCapabilityMap;
  generateProof: (input: AoemGenerateProofInput) => Promise<ZkProofBundle | null> | ZkProofBundle | null;
  verifyProof?: (proofBundle: ZkProofBundle) => Promise<boolean | null> | boolean | null;
}

export type ProgressKind = "query" | "tx" | "update";

export type ProgressStage =
  | "start"
  | "request_sent"
  | "response_received"
  | "submitted"
  | "polling"
  | "confirmed"
  | "done"
  | "failed";

export interface ProgressEvent {
  flowId: string;
  kind: ProgressKind;
  stage: ProgressStage;
  percent: number;
  method?: string;
  message?: string;
  timestampMs: number;
  data?: unknown;
}

export type ProgressHandler = (event: ProgressEvent) => void;

export interface DaoProposalSummary {
  proposalId: string;
  title?: string;
  status?: string;
  startTime?: string;
  endTime?: string;
}

export interface DaoVoteReceipt {
  proposalId: string;
  voter: string;
  vote: "for" | "against" | "abstain" | string;
  txHash?: string;
}

export interface DexSwapQuote {
  amountIn: string;
  amountOut: string;
  minAmountOut?: string;
  route?: unknown;
  priceImpactBps?: number;
}

export interface DualTrackPrice {
  symbolOrPair: string;
  internalPrice: string;
  externalPrice?: string;
  spreadBps?: number;
  timestamp?: string;
  internalSource?: string;
  externalSource?: string;
}

export type PersonaKeyProfile = "classic" | "privacy" | "pq" | "hybrid";

export interface UcaCreateInput {
  ucaId?: string;
  displayName?: string;
  locale?: string;
  tags?: string[];
  metadata?: Record<string, unknown>;
}

export interface UcaProfile {
  ucaId: string;
  displayName?: string;
  locale?: string;
  tags?: string[];
  metadata?: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface UcaUpdateInput {
  ucaId: string;
  displayName?: string;
  locale?: string;
  tags?: string[];
  metadata?: Record<string, unknown>;
}

export interface PersonaBindInput {
  ucaId: string;
  domain: WalletDomainOrExternal;
  chainNamespace?: string;
  chainId: string;
  address: string;
  keyProfile?: PersonaKeyProfile;
  label?: string;
  setDefault?: boolean;
  extra?: Record<string, unknown>;
}

export interface PersonaRef {
  domain: WalletDomainOrExternal;
  chainNamespace?: string;
  chainId: string;
  address: string;
}

export interface PersonaBinding {
  personaId: string;
  ucaId: string;
  domain: WalletDomainOrExternal;
  chainNamespace: string;
  chainId: string;
  address: string;
  keyProfile: PersonaKeyProfile;
  label?: string;
  isDefault: boolean;
  extra?: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export type KeyAlgorithm = "secp256k1" | "ed25519" | "mldsa" | "ring";

export type KeyOrigin = "generated" | "imported";

export type KeyStorageMode = "device_local" | "hardware_key";

export type SecretEncoding = "hex" | "base64" | "utf8" | "mnemonic";

export interface KeyGenerateInput {
  ucaId?: string;
  domain?: WalletDomainOrExternal;
  chainNamespace?: string;
  chainId?: string;
  algorithm?: KeyAlgorithm;
  keyProfile?: PersonaKeyProfile;
  label?: string;
  setDefault?: boolean;
  tags?: string[];
  storageMode?: KeyStorageMode;
  extra?: Record<string, unknown>;
}

export interface KeyImportInput {
  ucaId?: string;
  domain?: WalletDomainOrExternal;
  chainNamespace?: string;
  chainId?: string;
  algorithm?: KeyAlgorithm;
  keyProfile?: PersonaKeyProfile;
  label?: string;
  setDefault?: boolean;
  tags?: string[];
  storageMode?: KeyStorageMode;
  secretMaterial: string;
  secretEncoding?: SecretEncoding;
  publicHint?: string;
  addressHint?: string;
  extra?: Record<string, unknown>;
}

export interface KeyQuery {
  ucaId?: string;
  domain?: WalletDomainOrExternal;
  chainNamespace?: string;
  chainId?: string;
  algorithm?: KeyAlgorithm;
}

export interface ManagedKeyMeta {
  keyId: string;
  ucaId?: string;
  domain?: WalletDomainOrExternal;
  chainNamespace: string;
  chainId: string;
  algorithm: KeyAlgorithm;
  keyProfile: PersonaKeyProfile;
  origin: KeyOrigin;
  storageMode: KeyStorageMode;
  label?: string;
  tags?: string[];
  isDefault: boolean;
  publicHint?: string;
  addressHint?: string;
  extra?: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface KeyBackupPackage {
  version: "v1";
  exportedAt: string;
  keyMeta: ManagedKeyMeta;
  cipherText: string;
  nonce: string;
  saltB64: string;
}

export type SignatureEncoding = "hex" | "base64";

export type SignPath = "aoem" | "local_fallback";

export interface SignedPayloadKeyRef {
  keyId: string;
  algorithm: KeyAlgorithm;
  domain?: WalletDomainOrExternal;
  chainId: string;
  addressHint?: string;
  publicHint?: string;
}

export interface SignedPayloadRecovery {
  recoveredAddress?: string;
  recoveredPublicKey?: string;
}

export interface SignedPayloadVerification {
  verified: boolean;
  verifiedBy: "aoem_verifyDigest" | "none";
}

export interface GenericSignedPayloadV2 {
  version: "1";
  envelope: "novovm_wallet_key_signed_payload_v2";
  domain: WalletDomainOrExternal;
  chain: string;
  unsignedPayload: string;
  signature: string;
  signatureEncoding: SignatureEncoding;
  signatureFormat: string;
  signPath: SignPath;
  key: SignedPayloadKeyRef;
  signIntentId?: string;
  recovery?: SignedPayloadRecovery;
  verification?: SignedPayloadVerification;
}

export interface EvmSignedPayloadV1 {
  version: "1";
  envelope: "novovm_wallet_evm_signed_payload_v1";
  domain: "evm_plugin";
  chain: string;
  unsignedPayload: string;
  signature: string;
  signatureEncoding: SignatureEncoding;
  signatureFormat: "evm_digest_hex" | "evm_digest_b64" | string;
  signPath: SignPath;
  key: SignedPayloadKeyRef;
  signIntentId?: string;
  recovery?: SignedPayloadRecovery;
  verification?: SignedPayloadVerification;
}

export interface NovovmSignedPayloadV1 {
  version: "1";
  envelope: "novovm_wallet_novovm_signed_payload_v1";
  domain: "novovm_mainnet";
  chain: string;
  unsignedPayload: string;
  signature: string;
  signatureEncoding: SignatureEncoding;
  signatureFormat: "novovm_digest_hex" | "novovm_digest_b64" | string;
  signPath: SignPath;
  key: SignedPayloadKeyRef;
  signIntentId?: string;
  recovery?: SignedPayloadRecovery;
  verification?: SignedPayloadVerification;
}
