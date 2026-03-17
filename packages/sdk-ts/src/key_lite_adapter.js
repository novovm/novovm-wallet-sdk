"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createTransferSignerFromKeyLite = createTransferSignerFromKeyLite;
function createTransferSignerFromKeyLite(options) {
    const nowMs = options.nowMs ?? (() => Date.now());
    const ttlMs = options.intentTtlMs ?? 60000;
    return {
        async signTransfer(request) {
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
async function buildFallbackIntent(request, nowMs, ttlMs) {
    if (!request.transfer) {
        throw new Error("missing transfer for fallback sign intent");
    }
    const transfer = request.transfer;
    if (transfer.domain === "external_chain") {
        throw new Error("external_chain is unsupported in key-lite fallback intent");
    }
    const payloadHash = await sha256Hex(request.unsignedPayload);
    const challenge = await sha256Hex(`${request.signIntentId ?? ""}|${request.chain}|${request.unsignedPayload}|${nowMs}`);
    const intentId = request.signIntentId || `lite_${challenge.slice(2, 18)}`;
    const policyHash = await sha256Hex(`${transfer.domain}|${transfer.chain}|${transfer.standard}|${transfer.assetId}`);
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
function defaultComposeSignedPayload(input) {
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
async function sha256Hex(input) {
    const bytes = new TextEncoder().encode(input);
    const subtle = globalThis.crypto?.subtle;
    if (subtle) {
        const digest = await subtle.digest("SHA-256", bytes);
        return `0x${bytesToHex(new Uint8Array(digest))}`;
    }
    return `0x${fnv1aHex(input).repeat(8).slice(0, 64)}`;
}
function bytesToHex(bytes) {
    let out = "";
    for (let i = 0; i < bytes.length; i += 1) {
        out += bytes[i].toString(16).padStart(2, "0");
    }
    return out;
}
function fnv1aHex(input) {
    let hash = 0x811c9dc5;
    for (let i = 0; i < input.length; i += 1) {
        hash ^= input.charCodeAt(i);
        hash = Math.imul(hash, 0x01000193);
    }
    return (hash >>> 0).toString(16).padStart(8, "0");
}
