"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const src_1 = require("../../packages/sdk-ts/src");
const DEMO_FROM = "0x1111111111111111111111111111111111111111";
function createMockAoemBridge() {
    return {
        async signDigest(input) {
            const signature = await sha256Hex(["aoem_demo_sign_v1", input.algorithm, input.messageB64, input.secretB64].join("|"));
            return {
                signature,
                signatureEncoding: "hex",
                signatureFormat: "evm_digest_hex",
                recoveredAddress: DEMO_FROM,
                publicKey: "demo_public_key",
                signedPayload: undefined
            };
        },
        async verifyDigest(input) {
            const sig = input.signature.trim().toLowerCase();
            return sig.startsWith("0x") && sig.length === 66;
        }
    };
}
async function main() {
    (0, src_1.setAoemBridgeToGlobal)(createMockAoemBridge());
    const keyManager = new src_1.KeyManager();
    await keyManager.generateKey({
        ucaId: "uca_demo_001",
        domain: "evm_plugin",
        chainId: "eip155:1",
        algorithm: "secp256k1",
        label: "demo_evm_key",
        setDefault: true,
        password: "Password_123"
    });
    const signer = (0, src_1.createTransferSignerFromKeyManager)({
        keyManager,
        passwordProvider: () => "Password_123",
        verifyAfterSign: true
    });
    const transfer = {
        domain: "evm_plugin",
        chain: "eip155:1",
        standard: "erc20",
        assetId: "USDT",
        from: DEMO_FROM,
        to: "0x2222222222222222222222222222222222222222",
        amount: "1000000"
    };
    const request = {
        domain: transfer.domain,
        chain: transfer.chain,
        unsignedPayload: JSON.stringify({
            kind: "erc20_transfer",
            token: transfer.assetId,
            from: transfer.from,
            to: transfer.to,
            amount: transfer.amount
        }),
        signIntentId: "sign_demo_001",
        transfer
    };
    const signed = await signer.signTransfer(request);
    const parsed = (0, src_1.parseSignedPayload)(signed.signedPayload);
    const validation = (0, src_1.validateSignedPayloadForRequest)(request, signed.signedPayload, {
        strictEnvelope: true,
        strictRecoveryMatch: true,
        strictVerification: false
    });
    console.log("sign_path:", signed.signMeta?.["signPath"]);
    console.log("signed_envelope:", parsed.envelope);
    console.log("signed_verified:", parsed.verification?.verified);
    console.log("validation_ok:", validation.ok);
    if (!validation.ok) {
        console.log("validation_errors:", validation.errors.join("; "));
    }
    (0, src_1.setAoemBridgeToGlobal)(undefined);
}
main().catch((err) => {
    console.error(err);
});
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
