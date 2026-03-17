"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildDomainSignedPayload = buildDomainSignedPayload;
function buildDomainSignedPayload(input) {
    const keyRef = {
        keyId: input.key.keyId,
        algorithm: input.key.algorithm,
        domain: input.key.domain,
        chainId: input.key.chainId,
        addressHint: input.key.addressHint,
        publicHint: input.key.publicHint
    };
    if (input.domain === "evm_plugin") {
        const out = {
            version: "1",
            envelope: "novovm_wallet_evm_signed_payload_v1",
            domain: "evm_plugin",
            chain: input.chain,
            unsignedPayload: input.unsignedPayload,
            signature: input.signature,
            signatureEncoding: input.signatureEncoding,
            signatureFormat: input.signatureFormat,
            signPath: input.signPath,
            key: keyRef,
            signIntentId: input.signIntentId,
            recovery: {
                recoveredAddress: input.recoveredAddress,
                recoveredPublicKey: input.recoveredPublicKey
            },
            verification: {
                verified: input.verified === true,
                verifiedBy: input.verified === true ? "aoem_verifyDigest" : "none"
            }
        };
        return JSON.stringify(out);
    }
    if (input.domain === "novovm_mainnet") {
        const out = {
            version: "1",
            envelope: "novovm_wallet_novovm_signed_payload_v1",
            domain: "novovm_mainnet",
            chain: input.chain,
            unsignedPayload: input.unsignedPayload,
            signature: input.signature,
            signatureEncoding: input.signatureEncoding,
            signatureFormat: input.signatureFormat,
            signPath: input.signPath,
            key: keyRef,
            signIntentId: input.signIntentId,
            recovery: {
                recoveredAddress: input.recoveredAddress,
                recoveredPublicKey: input.recoveredPublicKey
            },
            verification: {
                verified: input.verified === true,
                verifiedBy: input.verified === true ? "aoem_verifyDigest" : "none"
            }
        };
        return JSON.stringify(out);
    }
    const out = {
        version: "1",
        envelope: "novovm_wallet_key_signed_payload_v2",
        domain: input.domain,
        chain: input.chain,
        unsignedPayload: input.unsignedPayload,
        signature: input.signature,
        signatureEncoding: input.signatureEncoding,
        signatureFormat: input.signatureFormat,
        signPath: input.signPath,
        key: keyRef,
        signIntentId: input.signIntentId,
        recovery: {
            recoveredAddress: input.recoveredAddress,
            recoveredPublicKey: input.recoveredPublicKey
        },
        verification: {
            verified: input.verified === true,
            verifiedBy: input.verified === true ? "aoem_verifyDigest" : "none"
        }
    };
    return JSON.stringify(out);
}
