import {
  EvmSignedPayloadV1,
  GenericSignedPayloadV2,
  KeyAlgorithm,
  NovovmSignedPayloadV1,
  SignPath,
  SignatureEncoding,
  SignedPayloadKeyRef,
  WalletDomainOrExternal
} from "./types";

export interface BuildSignedPayloadInput {
  domain: WalletDomainOrExternal;
  chain: string;
  unsignedPayload: string;
  signature: string;
  signatureEncoding: SignatureEncoding;
  signatureFormat: string;
  signPath: SignPath;
  signIntentId?: string;
  key: {
    keyId: string;
    algorithm: KeyAlgorithm;
    domain?: WalletDomainOrExternal;
    chainId: string;
    addressHint?: string;
    publicHint?: string;
  };
  recoveredAddress?: string;
  recoveredPublicKey?: string;
  verified?: boolean;
}

export function buildDomainSignedPayload(input: BuildSignedPayloadInput): string {
  const keyRef: SignedPayloadKeyRef = {
    keyId: input.key.keyId,
    algorithm: input.key.algorithm,
    domain: input.key.domain,
    chainId: input.key.chainId,
    addressHint: input.key.addressHint,
    publicHint: input.key.publicHint
  };
  if (input.domain === "evm_plugin") {
    const out: EvmSignedPayloadV1 = {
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
    const out: NovovmSignedPayloadV1 = {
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
  const out: GenericSignedPayloadV2 = {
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
