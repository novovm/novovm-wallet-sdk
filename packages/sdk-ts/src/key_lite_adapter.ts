import {
  TransferIntentSigner,
  TransferSignRequest,
  TransferSignResult
} from "./types";

export type KeyLiteMode = "airgap_qr" | "usb_c" | "local";

export interface KeyLiteAssetRef {
  domain: "novovm_mainnet" | "evm_plugin";
  chain: string;
  standard: string;
  assetId: string;
}

export interface KeyLiteSignIntentV1 {
  version: "1";
  intentId: string;
  domain: "novovm_mainnet" | "evm_plugin";
  chain: string;
  ucaId?: string;
  from?: string;
  to: string;
  amount: string;
  asset: KeyLiteAssetRef;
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

export interface KeyLiteSignResultV1 {
  version: "1";
  intentId: string;
  algorithm: string;
  signature: string;
  pubkeyHint?: string;
  deviceId?: string;
  attestation?: string;
  signedAtMs: number;
}

export interface KeyLiteModeSigner {
  signIntent(intent: KeyLiteSignIntentV1): Promise<KeyLiteSignResultV1>;
}

export interface KeyLiteTransferSignerOptions {
  liteSigner: KeyLiteModeSigner;
  signerMode?: KeyLiteMode;
  resolveIntent?: (
    request: TransferSignRequest
  ) => Promise<KeyLiteSignIntentV1> | KeyLiteSignIntentV1;
  composeSignedPayload?: (input: {
    request: TransferSignRequest;
    intent: KeyLiteSignIntentV1;
    signResult: KeyLiteSignResultV1;
  }) => Promise<string> | string;
  nowMs?: () => number;
  intentTtlMs?: number;
}

export function createTransferSignerFromKeyLite(
  options: KeyLiteTransferSignerOptions
): TransferIntentSigner {
  const nowMs = options.nowMs ?? (() => Date.now());
  const ttlMs = options.intentTtlMs ?? 60_000;
  return {
    async signTransfer(request: TransferSignRequest): Promise<TransferSignResult> {
      const intent = options.resolveIntent
        ? await options.resolveIntent(request)
        : await buildFallbackIntent(request, nowMs(), ttlMs);
      const signResult = await options.liteSigner.signIntent(intent);
      if (!signResult?.signature || signResult.intentId !== intent.intentId) {
        throw new Error("SIGN_FAILED");
      }
      const signedPayload = options.composeSignedPayload
        ? await options.composeSignedPayload({
            request,
            intent,
            signResult
          })
        : defaultComposeSignedPayload({
            request,
            intent,
            signResult
          });
      return {
        signedPayload,
        signerMode: options.signerMode,
        signature: signResult.signature,
        signMeta: {
          intentId: intent.intentId,
          algorithm: signResult.algorithm,
          signedAtMs: signResult.signedAtMs,
          deviceId: signResult.deviceId
        }
      };
    }
  };
}

async function buildFallbackIntent(
  request: TransferSignRequest,
  nowMs: number,
  ttlMs: number
): Promise<KeyLiteSignIntentV1> {
  if (!request.transfer) {
    throw new Error("missing transfer for fallback sign intent");
  }
  const transfer = request.transfer;
  if (transfer.domain === "external_chain") {
    throw new Error("external_chain is unsupported in key-lite fallback intent");
  }
  const payloadHash = await sha256Hex(request.unsignedPayload);
  const challenge = await sha256Hex(
    `${request.signIntentId ?? ""}|${request.chain}|${request.unsignedPayload}|${nowMs}`
  );
  const intentId = request.signIntentId || `lite_${challenge.slice(2, 18)}`;
  const policyHash = await sha256Hex(
    `${transfer.domain}|${transfer.chain}|${transfer.standard}|${transfer.assetId}`
  );
  return {
    version: "1",
    intentId,
    domain: transfer.domain,
    chain: transfer.chain,
    from: transfer.from,
    to: transfer.to,
    amount: transfer.amount,
    asset: {
      domain: transfer.domain,
      chain: transfer.chain,
      standard: transfer.standard,
      assetId: transfer.assetId
    },
    nonce: "0x0",
    fee: transfer.gasPolicy
      ? {
          gasLimit: transfer.gasPolicy.gasLimit,
          maxFeePerGas: transfer.gasPolicy.maxFeePerGas,
          maxPriorityFeePerGas: transfer.gasPolicy.maxPriorityFeePerGas
        }
      : undefined,
    payloadHash,
    policyHash,
    challenge,
    expiresAtMs: nowMs + ttlMs,
    humanReview: {
      title: "Transfer",
      lines: [
        `to: ${transfer.to}`,
        `amount: ${transfer.amount}`,
        `asset: ${transfer.standard}:${transfer.assetId}`,
        `chain: ${transfer.chain}`
      ]
    }
  };
}

function defaultComposeSignedPayload(input: {
  request: TransferSignRequest;
  intent: KeyLiteSignIntentV1;
  signResult: KeyLiteSignResultV1;
}): string {
  return JSON.stringify({
    version: "1",
    envelope: "novovm_wallet_signed_payload_v1",
    unsignedPayload: input.request.unsignedPayload,
    signature: input.signResult.signature,
    algorithm: input.signResult.algorithm,
    intentId: input.intent.intentId,
    payloadHash: input.intent.payloadHash,
    signer: {
      deviceId: input.signResult.deviceId,
      pubkeyHint: input.signResult.pubkeyHint,
      attestation: input.signResult.attestation
    }
  });
}

async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const subtle = (globalThis as { crypto?: { subtle?: SubtleCrypto } }).crypto?.subtle;
  if (subtle) {
    const digest = await subtle.digest("SHA-256", bytes);
    return `0x${bytesToHex(new Uint8Array(digest))}`;
  }
  return `0x${fnv1aHex(input).repeat(8).slice(0, 64)}`;
}

function bytesToHex(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i += 1) {
    out += bytes[i].toString(16).padStart(2, "0");
  }
  return out;
}

function fnv1aHex(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}
