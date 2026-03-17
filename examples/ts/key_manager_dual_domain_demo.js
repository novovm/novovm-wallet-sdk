"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const src_1 = require("../../packages/sdk-ts/src");
const DEMO_EVM_FROM = "0x1111111111111111111111111111111111111111";
const DEMO_NOVOVM_FROM = "novovm1demoaccount0001";
function createMockAoemBridge() {
    return {
        async signDigest(input) {
            const signature = await sha256Hex(["aoem_dual_demo_sign_v1", input.algorithm, input.messageB64, input.secretB64].join("|"));
            const evm = input.domain === "evm_plugin";
            return {
                signature,
                signatureEncoding: "hex",
                signatureFormat: evm ? "evm_digest_hex" : "novovm_digest_hex",
                recoveredAddress: evm ? DEMO_EVM_FROM : DEMO_NOVOVM_FROM,
                publicKey: evm ? "evm_demo_public_key" : "novovm_demo_public_key"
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
    try {
        const keyManager = new src_1.KeyManager();
        await keyManager.generateKey({
            ucaId: "uca_demo_dual_001",
            domain: "evm_plugin",
            chainId: "eip155:1",
            algorithm: "secp256k1",
            label: "demo_evm_key",
            setDefault: true,
            password: "Password_123"
        });
        await keyManager.generateKey({
            ucaId: "uca_demo_dual_001",
            domain: "novovm_mainnet",
            chainId: "novovm:mainnet",
            algorithm: "ed25519",
            label: "demo_novovm_key",
            setDefault: true,
            password: "Password_123"
        });
        const signer = (0, src_1.createTransferSignerFromKeyManager)({
            keyManager,
            passwordProvider: () => "Password_123",
            verifyAfterSign: true
        });
        const evmRequest = buildSignRequest({
            transfer: {
                domain: "evm_plugin",
                chain: "eip155:1",
                standard: "erc20",
                assetId: "USDT",
                from: DEMO_EVM_FROM,
                to: "0x2222222222222222222222222222222222222222",
                amount: "1000000"
            },
            signIntentId: "sign_demo_evm_001"
        });
        const novovmRequest = buildSignRequest({
            transfer: {
                domain: "novovm_mainnet",
                chain: "novovm:mainnet",
                standard: "web30",
                assetId: "SVM",
                from: DEMO_NOVOVM_FROM,
                to: "novovm1demoreceiver0001",
                amount: "5000000000"
            },
            signIntentId: "sign_demo_novovm_001"
        });
        const evmSigned = await signer.signTransfer(evmRequest);
        const novovmSigned = await signer.signTransfer(novovmRequest);
        const evmPayload = (0, src_1.parseSignedPayload)(evmSigned.signedPayload);
        const novovmPayload = (0, src_1.parseSignedPayload)(novovmSigned.signedPayload);
        console.log("dual_domain_compare:");
        console.log(JSON.stringify({
            evm: {
                envelope: evmPayload.envelope,
                domain: evmPayload.domain,
                chain: evmPayload.chain,
                signPath: evmPayload.signPath,
                verified: evmPayload.verification?.verified ?? false
            },
            novovm: {
                envelope: novovmPayload.envelope,
                domain: novovmPayload.domain,
                chain: novovmPayload.chain,
                signPath: novovmPayload.signPath,
                verified: novovmPayload.verification?.verified ?? false
            }
        }, null, 2));
    }
    finally {
        (0, src_1.setAoemBridgeToGlobal)(undefined);
    }
}
function buildSignRequest(input) {
    const transfer = input.transfer;
    return {
        domain: transfer.domain,
        chain: transfer.chain,
        unsignedPayload: JSON.stringify({
            kind: "asset_transfer",
            standard: transfer.standard,
            assetId: transfer.assetId,
            from: transfer.from,
            to: transfer.to,
            amount: transfer.amount
        }),
        signIntentId: input.signIntentId,
        transfer
    };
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
