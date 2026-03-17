import { AoemBridge, getAoemBridgeFromGlobal } from "./aoem_provider";
import { KeyManager } from "./key_manager";
import { buildDomainSignedPayload } from "./signed_payload_formats";
import { validateSignedPayloadForRequest } from "./signed_payload_validator";
import {
  KeyAlgorithm,
  ManagedKeyMeta,
  TransferIntentSigner,
  TransferSignRequest,
  TransferSignResult,
  WalletDomainOrExternal
} from "./types";

interface AoemSignResult {
  signature: string;
  signatureEncoding: "hex" | "base64";
  signedPayload?: string;
  signatureFormat?: string;
  recoveredAddress?: string;
  publicKey?: string;
  verified?: boolean;
}

export interface KeyManagerTransferSignerOptions {
  keyManager: KeyManager;
  passwordProvider: () => Promise<string> | string;
  keyId?: string;
  ucaId?: string;
  aoemBridge?: AoemBridge;
  preferAoem?: boolean;
  verifyAfterSign?: boolean;
  selectKey?: (
    request: TransferSignRequest
  ) => Promise<ManagedKeyMeta> | ManagedKeyMeta;
  strictDomainMatch?: boolean;
  strictChainMatch?: boolean;
  composeSignedPayload?: (input: {
    request: TransferSignRequest;
    key: ManagedKeyMeta;
    signature: string;
    signPath: "aoem" | "local_fallback";
    aoemSigned?: AoemSignResult | null;
  }) => Promise<string> | string;
}

export function createTransferSignerFromKeyManager(
  options: KeyManagerTransferSignerOptions
): TransferIntentSigner {
  const strictDomainMatch = options.strictDomainMatch ?? true;
  const strictChainMatch = options.strictChainMatch ?? true;
  const preferAoem = options.preferAoem ?? true;
  const verifyAfterSign = options.verifyAfterSign ?? true;
  const aoemBridge = options.aoemBridge ?? getAoemBridgeFromGlobal();

  return {
    async signTransfer(request: TransferSignRequest): Promise<TransferSignResult> {
      if (!request.transfer) {
        throw new Error("missing transfer request");
      }
      const key = options.selectKey
        ? await options.selectKey(request)
        : resolveSigningKey(options, request);
      validateKeyScope(key, request, strictDomainMatch, strictChainMatch);
      const password = await options.passwordProvider();
      const secretB64 = await options.keyManager.revealSecret({
        keyId: key.keyId,
        password,
        format: "base64"
      });

      const signMessage = buildSignMessageV1(request);
      const messageB64 = bytesToBase64(signMessage);
      const aoemSigned = preferAoem
        ? await tryAoemSign({
            bridge: aoemBridge,
            key,
            request,
            secretB64,
            messageB64,
            verifyAfterSign
          })
        : null;

      const signature =
        aoemSigned?.signature ??
        (await buildPseudoSignature({
          algorithm: key.algorithm,
          keyId: key.keyId,
          secretB64,
          request
        }));

      const signPath: "aoem" | "local_fallback" = aoemSigned ? "aoem" : "local_fallback";

      const signedPayload = options.composeSignedPayload
        ? await options.composeSignedPayload({
            request,
            key,
            signature,
            signPath,
            aoemSigned
          })
        : aoemSigned?.signedPayload ??
          defaultComposeSignedPayload({
            request,
            key,
            signature,
            signatureEncoding: aoemSigned?.signatureEncoding ?? "hex",
            signatureFormat:
              aoemSigned?.signatureFormat ??
              inferSignatureFormat(request, aoemSigned?.signatureEncoding ?? "hex"),
            signPath,
            recoveredAddress: aoemSigned?.recoveredAddress,
            recoveredPublicKey: aoemSigned?.publicKey,
            verified: aoemSigned?.verified
          });

      const payloadValidation = validateSignedPayloadForRequest(request, signedPayload, {
        strictEnvelope: true,
        strictRecoveryMatch: true,
        strictVerification: false
      });
      if (!payloadValidation.ok) {
        throw new Error(`signed payload invalid: ${payloadValidation.errors.join("; ")}`);
      }

      return {
        signedPayload,
        signerMode: "local",
        signature,
        signMeta: {
          keyId: key.keyId,
          algorithm: key.algorithm,
          domain: key.domain,
          chainId: key.chainId,
          addressHint: key.addressHint,
          publicHint: key.publicHint,
          signPath,
          signatureEncoding: aoemSigned?.signatureEncoding ?? "hex",
          signatureFormat:
            aoemSigned?.signatureFormat ??
            inferSignatureFormat(request, aoemSigned?.signatureEncoding ?? "hex"),
          recoveredAddress: aoemSigned?.recoveredAddress,
          recoveredPublicKey: aoemSigned?.publicKey,
          verified: aoemSigned?.verified ?? false
        }
      };
    }
  };
}

async function tryAoemSign(input: {
  bridge?: AoemBridge;
  key: ManagedKeyMeta;
  request: TransferSignRequest;
  secretB64: string;
  messageB64: string;
  verifyAfterSign: boolean;
}): Promise<AoemSignResult | null> {
  const bridge = input.bridge;
  if (!bridge?.signDigest) {
    return null;
  }
  const algorithm = normalizeAlgorithm(input.key.algorithm);
  if (!algorithm) {
    return null;
  }
  const out = await bridge.signDigest({
    algorithm,
    messageB64: input.messageB64,
    secretB64: input.secretB64,
    keyId: input.key.keyId,
    domain: input.key.domain,
    chainId: input.key.chainId
  });
  if (!out?.signature) {
    return null;
  }

  const signatureEncoding = out.signatureEncoding ?? "hex";
  let verified = false;
  if (input.verifyAfterSign && bridge.verifyDigest) {
    const verifiedOut = await bridge.verifyDigest({
      algorithm,
      messageB64: input.messageB64,
      signature: out.signature,
      signatureEncoding,
      keyId: input.key.keyId,
      publicKey: out.publicKey,
      recoveredAddress: out.recoveredAddress,
      domain: input.key.domain,
      chainId: input.key.chainId
    });
    if (verifiedOut === false) {
      throw new Error("aoem verifyDigest failed");
    }
    verified = verifiedOut === true;
  }

  return {
    signature: out.signature,
    signatureEncoding,
    signedPayload: out.signedPayload,
    signatureFormat: out.signatureFormat,
    recoveredAddress: out.recoveredAddress,
    publicKey: out.publicKey,
    verified
  };
}

function normalizeAlgorithm(v: string): KeyAlgorithm | null {
  if (v === "secp256k1" || v === "ed25519" || v === "mldsa" || v === "ring") {
    return v;
  }
  return null;
}

function resolveSigningKey(
  options: KeyManagerTransferSignerOptions,
  request: TransferSignRequest
): ManagedKeyMeta {
  const transfer = request.transfer;
  if (!transfer) {
    throw new Error("missing transfer request");
  }
  if (options.keyId) {
    const key = options.keyManager.getKeyMeta(options.keyId);
    if (!key) {
      throw new Error(`key not found: ${options.keyId}`);
    }
    return key;
  }
  const keys = options.keyManager.listKeys({
    ucaId: options.ucaId,
    domain: transfer.domain,
    chainId: transfer.chain
  });
  if (keys.length === 0) {
    const fallback = options.keyManager.listKeys({
      ucaId: options.ucaId,
      domain: transfer.domain
    });
    if (fallback.length === 0) {
      throw new Error(
        `no key available for domain=${transfer.domain}, chain=${transfer.chain}`
      );
    }
    return pickDefaultFirst(fallback);
  }
  return pickDefaultFirst(keys);
}

function pickDefaultFirst(keys: ManagedKeyMeta[]): ManagedKeyMeta {
  const preferred = keys.find((x) => x.isDefault);
  return preferred ?? keys[0];
}

function validateKeyScope(
  key: ManagedKeyMeta,
  request: TransferSignRequest,
  strictDomainMatch: boolean,
  strictChainMatch: boolean
): void {
  if (!request.transfer) {
    throw new Error("missing transfer");
  }
  const transfer = request.transfer;
  if (strictDomainMatch && key.domain !== undefined && key.domain !== transfer.domain) {
    throw new Error(
      `key domain mismatch: key=${key.domain}, transfer=${transfer.domain}`
    );
  }
  if (
    strictChainMatch &&
    key.chainId !== undefined &&
    normalizeChainId(key.chainId) !== normalizeChainId(transfer.chain)
  ) {
    throw new Error(
      `key chain mismatch: key=${key.chainId}, transfer=${transfer.chain}`
    );
  }
}

function normalizeChainId(v?: string): string {
  return (v ?? "").trim().toLowerCase();
}

function buildSignMessageV1(request: TransferSignRequest): Uint8Array {
  return new TextEncoder().encode(
    [
      "novovm_wallet_sign_message_v1",
      request.domain,
      request.chain,
      request.signIntentId ?? "",
      request.unsignedPayload
    ].join("|")
  );
}

async function buildPseudoSignature(input: {
  algorithm: string;
  keyId: string;
  secretB64: string;
  request: TransferSignRequest;
}): Promise<string> {
  const body = [
    "novovm_wallet_local_sign_v1",
    input.algorithm,
    input.keyId,
    input.request.domain,
    input.request.chain,
    input.request.signIntentId ?? "",
    input.request.unsignedPayload,
    input.secretB64
  ].join("|");
  return sha256Hex(body);
}

function inferSignatureFormat(
  request: TransferSignRequest,
  signatureEncoding: "hex" | "base64"
): string {
  if (request.domain === "evm_plugin") {
    return signatureEncoding === "hex" ? "evm_digest_hex" : "evm_digest_b64";
  }
  return signatureEncoding === "hex" ? "novovm_digest_hex" : "novovm_digest_b64";
}

function defaultComposeSignedPayload(input: {
  request: TransferSignRequest;
  key: ManagedKeyMeta;
  signature: string;
  signatureEncoding: "hex" | "base64";
  signatureFormat: string;
  signPath: "aoem" | "local_fallback";
  recoveredAddress?: string;
  recoveredPublicKey?: string;
  verified?: boolean;
}): string {
  return buildDomainSignedPayload({
    domain: input.request.domain,
    chain: input.request.chain,
    unsignedPayload: input.request.unsignedPayload,
    signature: input.signature,
    signatureEncoding: input.signatureEncoding,
    signatureFormat: input.signatureFormat,
    signPath: input.signPath,
    signIntentId: input.request.signIntentId,
    key: {
      keyId: input.key.keyId,
      algorithm: input.key.algorithm,
      domain: input.key.domain,
      chainId: input.key.chainId,
      addressHint: input.key.addressHint,
      publicHint: input.key.publicHint
    },
    recoveredAddress: input.recoveredAddress,
    recoveredPublicKey: input.recoveredPublicKey,
    verified: input.verified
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

function bytesToBase64(bytes: Uint8Array): string {
  if (typeof btoa === "function") {
    let bin = "";
    for (const b of bytes) {
      bin += String.fromCharCode(b);
    }
    return btoa(bin);
  }
  const maybeBuffer = (globalThis as {
    Buffer?: { from: (src: Uint8Array) => { toString: (enc: string) => string } };
  }).Buffer;
  if (maybeBuffer) {
    return maybeBuffer.from(bytes).toString("base64");
  }
  throw new Error("base64 encode unavailable");
}

export function isKeyCompatibleWithDomain(
  key: ManagedKeyMeta,
  domain: WalletDomainOrExternal
): boolean {
  return key.domain === undefined || key.domain === domain;
}
