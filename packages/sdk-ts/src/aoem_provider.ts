import {
  AoemCapabilityMap,
  AoemGenerateProofInput,
  AoemProofProvider,
  LocalZkProofType,
  ZkProofBundle
} from "./types";

interface AoemBulletproofEnvelopeV1 {
  bits: number;
  commitmentB64: string;
  proofB64: string;
}

interface AoemRingctEnvelopeV1 {
  ringSize: number;
  txEncoding: number;
  txPayloadB64: string;
}

interface AoemGroth16EnvelopeV1 {
  vkB64: string;
  proofB64: string;
  publicInputsB64: string;
}

export interface AoemBridge {
  getCapabilities?: () => Promise<Partial<AoemCapabilityMap>> | Partial<AoemCapabilityMap>;
  signDigest?: (input: {
    algorithm: "secp256k1" | "ed25519" | "mldsa" | "ring";
    messageB64: string;
    secretB64: string;
    keyId?: string;
    domain?: string;
    chainId?: string;
  }) =>
    | Promise<{
        signature: string;
        signatureEncoding?: "hex" | "base64";
        signedPayload?: string;
        signatureFormat?: string;
        recoveredAddress?: string;
        publicKey?: string;
      } | null>
    | {
        signature: string;
        signatureEncoding?: "hex" | "base64";
        signedPayload?: string;
        signatureFormat?: string;
        recoveredAddress?: string;
        publicKey?: string;
      }
    | null;
  verifyDigest?: (input: {
    algorithm: "secp256k1" | "ed25519" | "mldsa" | "ring";
    messageB64: string;
    signature: string;
    signatureEncoding?: "hex" | "base64";
    keyId?: string;
    publicKey?: string;
    recoveredAddress?: string;
    domain?: string;
    chainId?: string;
  }) => Promise<boolean | null> | boolean | null;
  bulletproofProve?: (input: {
    amountDecimal: string;
    bits: number;
    context: AoemGenerateProofInput;
  }) => Promise<{ commitmentB64: string; proofB64: string } | null> | { commitmentB64: string; proofB64: string } | null;
  bulletproofVerify?: (input: {
    commitmentB64: string;
    proofB64: string;
    bits: number;
  }) => Promise<boolean | null> | boolean | null;
  ringctProve?: (input: {
    messageB64: string;
    amountDecimal: string;
    ringSize: number;
    txEncoding: number;
    context: AoemGenerateProofInput;
  }) => Promise<{ txPayloadB64: string; txEncoding?: number } | null> | { txPayloadB64: string; txEncoding?: number } | null;
  ringctVerify?: (input: {
    txPayloadB64: string;
    txEncoding: number;
  }) => Promise<boolean | null> | boolean | null;
  groth16Prove?: (input: {
    witnessB64: string;
    context: AoemGenerateProofInput;
  }) => Promise<{ vkB64: string; proofB64: string; publicInputsB64: string } | null> | { vkB64: string; proofB64: string; publicInputsB64: string } | null;
  groth16Verify?: (input: {
    vkB64: string;
    proofB64: string;
    publicInputsB64: string;
  }) => Promise<boolean | null> | boolean | null;
}

export function createAoemProofProvider(bridge: AoemBridge): AoemProofProvider {
  return {
    getCapabilities: async () => {
      const defaults: AoemCapabilityMap = {
        bulletproof: !!bridge.bulletproofProve && !!bridge.bulletproofVerify,
        ringct: !!bridge.ringctProve && !!bridge.ringctVerify,
        groth16: !!bridge.groth16Prove && !!bridge.groth16Verify
      };
      if (!bridge.getCapabilities) {
        return defaults;
      }
      const ext = await bridge.getCapabilities();
      return {
        bulletproof: ext.bulletproof ?? defaults.bulletproof,
        ringct: ext.ringct ?? defaults.ringct,
        groth16: ext.groth16 ?? defaults.groth16
      };
    },
    generateProof: async (input) => generateAoemProof(bridge, input),
    verifyProof: async (proofBundle) => verifyAoemProof(bridge, proofBundle)
  };
}

export function createAoemProofProviderFromGlobal(): AoemProofProvider | undefined {
  const bridge = getAoemBridgeFromGlobal();
  if (!bridge) {
    return undefined;
  }
  return createAoemProofProvider(bridge);
}

export function setAoemBridgeToGlobal(bridge?: AoemBridge): void {
  const g = globalThis as { __NOVOVM_AOEM_BRIDGE?: AoemBridge };
  if (bridge) {
    g.__NOVOVM_AOEM_BRIDGE = bridge;
    return;
  }
  delete g.__NOVOVM_AOEM_BRIDGE;
}

export function getAoemBridgeFromGlobal(): AoemBridge | undefined {
  return (globalThis as { __NOVOVM_AOEM_BRIDGE?: AoemBridge }).__NOVOVM_AOEM_BRIDGE;
}

async function generateAoemProof(
  bridge: AoemBridge,
  input: AoemGenerateProofInput
): Promise<ZkProofBundle | null> {
  switch (input.proofType) {
    case "bulletproof":
      return generateBulletproof(bridge, input);
    case "ringct":
      return generateRingct(bridge, input);
    case "groth16":
      return generateGroth16(bridge, input);
    default:
      return null;
  }
}

async function verifyAoemProof(
  bridge: AoemBridge,
  proofBundle: ZkProofBundle
): Promise<boolean | null> {
  const type = normalizeAoemProofType(proofBundle.proofType);
  if (!type) {
    return null;
  }
  const envelopeRaw = base64ToBytes(proofBundle.proof);
  const envelope = JSON.parse(new TextDecoder().decode(envelopeRaw)) as Record<string, unknown>;

  if (type === "bulletproof" && bridge.bulletproofVerify) {
    const x = envelope as unknown as AoemBulletproofEnvelopeV1;
    const out = await bridge.bulletproofVerify({
      commitmentB64: x.commitmentB64,
      proofB64: x.proofB64,
      bits: x.bits
    });
    return typeof out === "boolean" ? out : null;
  }
  if (type === "ringct" && bridge.ringctVerify) {
    const x = envelope as unknown as AoemRingctEnvelopeV1;
    const out = await bridge.ringctVerify({
      txPayloadB64: x.txPayloadB64,
      txEncoding: x.txEncoding
    });
    return typeof out === "boolean" ? out : null;
  }
  if (type === "groth16" && bridge.groth16Verify) {
    const x = envelope as unknown as AoemGroth16EnvelopeV1;
    const out = await bridge.groth16Verify({
      vkB64: x.vkB64,
      proofB64: x.proofB64,
      publicInputsB64: x.publicInputsB64
    });
    return typeof out === "boolean" ? out : null;
  }
  return null;
}

async function generateBulletproof(
  bridge: AoemBridge,
  input: AoemGenerateProofInput
): Promise<ZkProofBundle | null> {
  if (!bridge.bulletproofProve) {
    return null;
  }
  const amount = await deriveAmountDecimal(
    "novovm_local_data_aoem_bulletproof_amount",
    input
  );
  const bits = 64;
  const proved = await bridge.bulletproofProve({
    amountDecimal: amount,
    bits,
    context: input
  });
  if (!proved) {
    return null;
  }
  const envelope: AoemBulletproofEnvelopeV1 = {
    bits,
    commitmentB64: proved.commitmentB64,
    proofB64: proved.proofB64
  };
  return {
    proofType: "aoem_bulletproof_v1",
    proof: bytesToBase64(new TextEncoder().encode(JSON.stringify(envelope))),
    publicInputsHash: input.publicInputsHash
  };
}

async function generateRingct(
  bridge: AoemBridge,
  input: AoemGenerateProofInput
): Promise<ZkProofBundle | null> {
  if (!bridge.ringctProve) {
    return null;
  }
  const amount = await deriveAmountDecimal(
    "novovm_local_data_aoem_ringct_amount",
    input
  );
  const message = await sha256Bytes(
    [
      "novovm_local_data_aoem_ringct_message",
      input.userId,
      input.dataId,
      input.challenge,
      input.commitment
    ].join("|")
  );
  const ringSize = 8;
  const txEncoding = 0;
  const proved = await bridge.ringctProve({
    messageB64: bytesToBase64(message),
    amountDecimal: amount,
    ringSize,
    txEncoding,
    context: input
  });
  if (!proved) {
    return null;
  }
  const envelope: AoemRingctEnvelopeV1 = {
    ringSize,
    txEncoding: proved.txEncoding ?? txEncoding,
    txPayloadB64: proved.txPayloadB64
  };
  return {
    proofType: "aoem_ringct_v1",
    proof: bytesToBase64(new TextEncoder().encode(JSON.stringify(envelope))),
    publicInputsHash: input.publicInputsHash
  };
}

async function generateGroth16(
  bridge: AoemBridge,
  input: AoemGenerateProofInput
): Promise<ZkProofBundle | null> {
  if (!bridge.groth16Prove) {
    return null;
  }
  const seed = await sha256Bytes(
    [
      "novovm_local_data_aoem_groth16_witness",
      input.userId,
      input.dataId,
      input.challenge,
      input.commitment
    ].join("|")
  );
  const witness = new Uint8Array(24);
  witness.set(seed.subarray(0, 24), 0);

  const proved = await bridge.groth16Prove({
    witnessB64: bytesToBase64(witness),
    context: input
  });
  if (!proved) {
    return null;
  }
  const envelope: AoemGroth16EnvelopeV1 = {
    vkB64: proved.vkB64,
    proofB64: proved.proofB64,
    publicInputsB64: proved.publicInputsB64
  };
  return {
    proofType: "aoem_groth16_v1",
    proof: bytesToBase64(new TextEncoder().encode(JSON.stringify(envelope))),
    publicInputsHash: input.publicInputsHash
  };
}

function normalizeAoemProofType(proofType: string): LocalZkProofType | null {
  const t = proofType.toLowerCase();
  if (t === "aoem_bulletproof_v1") {
    return "bulletproof";
  }
  if (t === "aoem_ringct_v1") {
    return "ringct";
  }
  if (t === "aoem_groth16_v1") {
    return "groth16";
  }
  return null;
}

async function deriveAmountDecimal(prefix: string, input: AoemGenerateProofInput): Promise<string> {
  const seed = await sha256Bytes(
    [prefix, input.userId, input.dataId, input.challenge, input.commitment].join("|")
  );
  return u128LeToDecimal(seed.subarray(0, 16));
}

async function sha256Bytes(input: string): Promise<Uint8Array> {
  const c = (globalThis as { crypto?: Crypto }).crypto;
  if (!c?.subtle) {
    throw new Error("WebCrypto unavailable in runtime");
  }
  const digest = await c.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return new Uint8Array(digest);
}

function u128LeToDecimal(bytes16: Uint8Array): string {
  let out = 0n;
  for (let i = 15; i >= 0; i--) {
    out = (out << 8n) + BigInt(bytes16[i] ?? 0);
  }
  return out.toString(10);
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

function base64ToBytes(v: string): Uint8Array {
  if (typeof atob === "function") {
    const bin = atob(v);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      out[i] = bin.charCodeAt(i);
    }
    return out;
  }
  const maybeBuffer = (globalThis as {
    Buffer?: { from: (src: string, enc: string) => { length: number; [idx: number]: number } };
  }).Buffer;
  if (maybeBuffer) {
    const buf = maybeBuffer.from(v, "base64");
    const out = new Uint8Array(buf.length);
    for (let i = 0; i < buf.length; i++) {
      out[i] = buf[i];
    }
    return out;
  }
  throw new Error("base64 decode unavailable");
}
