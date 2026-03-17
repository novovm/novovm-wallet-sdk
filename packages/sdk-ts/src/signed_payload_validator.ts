import {
  EvmSignedPayloadV1,
  GenericSignedPayloadV2,
  NovovmSignedPayloadV1,
  TransferSignRequest,
  WalletDomainOrExternal
} from "./types";

export type AnySignedPayload =
  | GenericSignedPayloadV2
  | EvmSignedPayloadV1
  | NovovmSignedPayloadV1;

export interface SignedPayloadValidationResult {
  ok: boolean;
  errors: string[];
  warnings: string[];
  payload?: AnySignedPayload;
}

export interface SignedPayloadValidationOptions {
  strictEnvelope?: boolean;
  strictRecoveryMatch?: boolean;
  strictVerification?: boolean;
}

export function parseSignedPayload(raw: string): AnySignedPayload {
  const parsed = JSON.parse(raw) as Record<string, unknown>;
  if (parsed.version !== "1") {
    throw new Error("invalid payload.version");
  }
  const envelope = String(parsed.envelope ?? "");
  if (
    envelope !== "novovm_wallet_evm_signed_payload_v1" &&
    envelope !== "novovm_wallet_novovm_signed_payload_v1" &&
    envelope !== "novovm_wallet_key_signed_payload_v2"
  ) {
    throw new Error(`unsupported payload.envelope: ${envelope}`);
  }
  return parsed as unknown as AnySignedPayload;
}

export function validateSignedPayloadForRequest(
  request: TransferSignRequest,
  rawSignedPayload: string,
  options?: SignedPayloadValidationOptions
): SignedPayloadValidationResult {
  const strictEnvelope = options?.strictEnvelope ?? true;
  const strictRecoveryMatch = options?.strictRecoveryMatch ?? true;
  const strictVerification = options?.strictVerification ?? false;
  const errors: string[] = [];
  const warnings: string[] = [];
  let payload: AnySignedPayload | undefined;

  try {
    payload = parseSignedPayload(rawSignedPayload);
  } catch (err) {
    const message = err instanceof Error ? err.message : "invalid signed payload";
    return {
      ok: false,
      errors: [message],
      warnings
    };
  }

  if (payload.domain !== request.domain) {
    errors.push(`payload domain mismatch: payload=${payload.domain}, request=${request.domain}`);
  }
  if (normalize(payload.chain) !== normalize(request.chain)) {
    errors.push(`payload chain mismatch: payload=${payload.chain}, request=${request.chain}`);
  }
  if (payload.unsignedPayload !== request.unsignedPayload) {
    errors.push("payload unsignedPayload mismatch");
  }
  if ((request.signIntentId ?? "") !== (payload.signIntentId ?? "")) {
    errors.push(
      `payload signIntentId mismatch: payload=${payload.signIntentId ?? ""}, request=${request.signIntentId ?? ""}`
    );
  }
  if (payload.key?.domain && payload.key.domain !== request.domain) {
    errors.push(`payload.key.domain mismatch: key=${payload.key.domain}, request=${request.domain}`);
  }
  if (normalize(payload.key?.chainId ?? "") !== normalize(request.chain)) {
    warnings.push(
      `payload.key.chainId mismatch: key=${payload.key?.chainId ?? ""}, request=${request.chain}`
    );
  }

  if (!isValidSignatureEncoding(payload.signatureEncoding)) {
    errors.push(`unsupported signatureEncoding: ${String(payload.signatureEncoding)}`);
  }
  if (!payload.signature || payload.signature.trim().length === 0) {
    errors.push("signature is empty");
  }
  if (!payload.signatureFormat || payload.signatureFormat.trim().length === 0) {
    errors.push("signatureFormat is empty");
  }
  if (payload.signPath !== "aoem" && payload.signPath !== "local_fallback") {
    errors.push(`unsupported signPath: ${String(payload.signPath)}`);
  }

  const expectedEnvelope = expectedEnvelopeByDomain(request.domain);
  if (strictEnvelope && payload.envelope !== expectedEnvelope) {
    errors.push(
      `payload envelope mismatch: payload=${payload.envelope}, expected=${expectedEnvelope}`
    );
  }
  if (!strictEnvelope && payload.envelope !== expectedEnvelope) {
    warnings.push(
      `payload envelope mismatch (non-strict): payload=${payload.envelope}, expected=${expectedEnvelope}`
    );
  }

  if (strictRecoveryMatch && request.transfer?.from && payload.recovery?.recoveredAddress) {
    const from = normalizeAddressMaybe(request.domain, request.transfer.from);
    const recovered = normalizeAddressMaybe(request.domain, payload.recovery.recoveredAddress);
    if (from !== recovered) {
      errors.push(`recoveredAddress mismatch: from=${request.transfer.from}, recovered=${payload.recovery.recoveredAddress}`);
    }
  }

  if (strictVerification && payload.verification?.verified !== true) {
    errors.push("payload verification.verified is not true under strictVerification");
  }
  if (!strictVerification && payload.verification?.verified !== true) {
    warnings.push("payload verification.verified is false");
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    payload
  };
}

function expectedEnvelopeByDomain(domain: WalletDomainOrExternal): string {
  if (domain === "evm_plugin") {
    return "novovm_wallet_evm_signed_payload_v1";
  }
  if (domain === "novovm_mainnet") {
    return "novovm_wallet_novovm_signed_payload_v1";
  }
  return "novovm_wallet_key_signed_payload_v2";
}

function isValidSignatureEncoding(v: string): boolean {
  return v === "hex" || v === "base64";
}

function normalize(v: string): string {
  return v.trim().toLowerCase();
}

function normalizeAddressMaybe(domain: WalletDomainOrExternal, address: string): string {
  const x = address.trim();
  if (domain === "evm_plugin") {
    return x.toLowerCase();
  }
  return x;
}
