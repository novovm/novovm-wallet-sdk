"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createAoemProofProvider = createAoemProofProvider;
exports.createAoemProofProviderFromGlobal = createAoemProofProviderFromGlobal;
exports.setAoemBridgeToGlobal = setAoemBridgeToGlobal;
exports.getAoemBridgeFromGlobal = getAoemBridgeFromGlobal;
function createAoemProofProvider(bridge) {
    return {
        getCapabilities: async () => {
            const defaults = {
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
function createAoemProofProviderFromGlobal() {
    const bridge = getAoemBridgeFromGlobal();
    if (!bridge) {
        return undefined;
    }
    return createAoemProofProvider(bridge);
}
function setAoemBridgeToGlobal(bridge) {
    const g = globalThis;
    if (bridge) {
        g.__NOVOVM_AOEM_BRIDGE = bridge;
        return;
    }
    delete g.__NOVOVM_AOEM_BRIDGE;
}
function getAoemBridgeFromGlobal() {
    return globalThis.__NOVOVM_AOEM_BRIDGE;
}
async function generateAoemProof(bridge, input) {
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
async function verifyAoemProof(bridge, proofBundle) {
    const type = normalizeAoemProofType(proofBundle.proofType);
    if (!type) {
        return null;
    }
    const envelopeRaw = base64ToBytes(proofBundle.proof);
    const envelope = JSON.parse(new TextDecoder().decode(envelopeRaw));
    if (type === "bulletproof" && bridge.bulletproofVerify) {
        const x = envelope;
        const out = await bridge.bulletproofVerify({
            commitmentB64: x.commitmentB64,
            proofB64: x.proofB64,
            bits: x.bits
        });
        return typeof out === "boolean" ? out : null;
    }
    if (type === "ringct" && bridge.ringctVerify) {
        const x = envelope;
        const out = await bridge.ringctVerify({
            txPayloadB64: x.txPayloadB64,
            txEncoding: x.txEncoding
        });
        return typeof out === "boolean" ? out : null;
    }
    if (type === "groth16" && bridge.groth16Verify) {
        const x = envelope;
        const out = await bridge.groth16Verify({
            vkB64: x.vkB64,
            proofB64: x.proofB64,
            publicInputsB64: x.publicInputsB64
        });
        return typeof out === "boolean" ? out : null;
    }
    return null;
}
async function generateBulletproof(bridge, input) {
    if (!bridge.bulletproofProve) {
        return null;
    }
    const amount = await deriveAmountDecimal("novovm_local_data_aoem_bulletproof_amount", input);
    const bits = 64;
    const proved = await bridge.bulletproofProve({
        amountDecimal: amount,
        bits,
        context: input
    });
    if (!proved) {
        return null;
    }
    const envelope = {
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
async function generateRingct(bridge, input) {
    if (!bridge.ringctProve) {
        return null;
    }
    const amount = await deriveAmountDecimal("novovm_local_data_aoem_ringct_amount", input);
    const message = await sha256Bytes([
        "novovm_local_data_aoem_ringct_message",
        input.userId,
        input.dataId,
        input.challenge,
        input.commitment
    ].join("|"));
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
    const envelope = {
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
async function generateGroth16(bridge, input) {
    if (!bridge.groth16Prove) {
        return null;
    }
    const seed = await sha256Bytes([
        "novovm_local_data_aoem_groth16_witness",
        input.userId,
        input.dataId,
        input.challenge,
        input.commitment
    ].join("|"));
    const witness = new Uint8Array(24);
    witness.set(seed.subarray(0, 24), 0);
    const proved = await bridge.groth16Prove({
        witnessB64: bytesToBase64(witness),
        context: input
    });
    if (!proved) {
        return null;
    }
    const envelope = {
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
function normalizeAoemProofType(proofType) {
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
async function deriveAmountDecimal(prefix, input) {
    const seed = await sha256Bytes([prefix, input.userId, input.dataId, input.challenge, input.commitment].join("|"));
    return u128LeToDecimal(seed.subarray(0, 16));
}
async function sha256Bytes(input) {
    const c = globalThis.crypto;
    if (!c?.subtle) {
        throw new Error("WebCrypto unavailable in runtime");
    }
    const digest = await c.subtle.digest("SHA-256", new TextEncoder().encode(input));
    return new Uint8Array(digest);
}
function u128LeToDecimal(bytes16) {
    let out = 0n;
    for (let i = 15; i >= 0; i--) {
        out = (out << 8n) + BigInt(bytes16[i] ?? 0);
    }
    return out.toString(10);
}
function bytesToBase64(bytes) {
    if (typeof btoa === "function") {
        let bin = "";
        for (const b of bytes) {
            bin += String.fromCharCode(b);
        }
        return btoa(bin);
    }
    const maybeBuffer = globalThis.Buffer;
    if (maybeBuffer) {
        return maybeBuffer.from(bytes).toString("base64");
    }
    throw new Error("base64 encode unavailable");
}
function base64ToBytes(v) {
    if (typeof atob === "function") {
        const bin = atob(v);
        const out = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) {
            out[i] = bin.charCodeAt(i);
        }
        return out;
    }
    const maybeBuffer = globalThis.Buffer;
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
