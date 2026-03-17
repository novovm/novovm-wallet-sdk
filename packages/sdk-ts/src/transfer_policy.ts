import { AssetTransferInput, WalletDomainOrExternal } from "./types";

export interface UcaTransferPolicy {
  allowedDomains?: WalletDomainOrExternal[];
  allowedChains?: string[];
  allowlistTo?: string[];
  denylistTo?: string[];
  maxAmountPerTxByAsset?: Record<string, string>;
}

export interface PolicyDecision {
  ok: boolean;
  code?: "DOMAIN_DENIED" | "CHAIN_DENIED" | "TO_DENIED" | "AMOUNT_EXCEEDED";
  message?: string;
}

export function evaluateUcaTransferPolicy(input: {
  policy?: UcaTransferPolicy;
  transfer: AssetTransferInput;
}): PolicyDecision {
  const policy = input.policy;
  const transfer = input.transfer;
  if (!policy) {
    return { ok: true };
  }

  if (policy.allowedDomains && policy.allowedDomains.length > 0) {
    if (!policy.allowedDomains.includes(transfer.domain)) {
      return {
        ok: false,
        code: "DOMAIN_DENIED",
        message: `domain '${transfer.domain}' is not allowed`
      };
    }
  }

  if (policy.allowedChains && policy.allowedChains.length > 0) {
    const chainAllowed = policy.allowedChains.some(
      (x) => normalizeChain(x) === normalizeChain(transfer.chain)
    );
    if (!chainAllowed) {
      return {
        ok: false,
        code: "CHAIN_DENIED",
        message: `chain '${transfer.chain}' is not allowed`
      };
    }
  }

  if (policy.allowlistTo && policy.allowlistTo.length > 0) {
    const allow = policy.allowlistTo.some((x) => normalizeAddress(x) === normalizeAddress(transfer.to));
    if (!allow) {
      return {
        ok: false,
        code: "TO_DENIED",
        message: `recipient '${transfer.to}' is not in allowlist`
      };
    }
  }

  if (policy.denylistTo && policy.denylistTo.length > 0) {
    const denied = policy.denylistTo.some((x) => normalizeAddress(x) === normalizeAddress(transfer.to));
    if (denied) {
      return {
        ok: false,
        code: "TO_DENIED",
        message: `recipient '${transfer.to}' is in denylist`
      };
    }
  }

  const maxMap = policy.maxAmountPerTxByAsset;
  if (maxMap && Object.keys(maxMap).length > 0) {
    const keyExact = toAssetPolicyKey(transfer);
    const keyByAsset = transfer.assetId;
    const maxRaw = maxMap[keyExact] ?? maxMap[keyByAsset];
    if (maxRaw !== undefined) {
      const amount = parseAmount(transfer.amount);
      const max = parseAmount(maxRaw);
      if (amount > max) {
        return {
          ok: false,
          code: "AMOUNT_EXCEEDED",
          message: `amount '${transfer.amount}' exceeds max '${maxRaw}'`
        };
      }
    }
  }

  return { ok: true };
}

export function toAssetPolicyKey(input: AssetTransferInput): string {
  return `${input.domain}:${normalizeChain(input.chain)}:${input.standard}:${input.assetId}`;
}

function normalizeChain(input: string): string {
  return input.trim().toLowerCase();
}

function normalizeAddress(input: string): string {
  return input.trim().toLowerCase();
}

function parseAmount(value: string): bigint {
  const x = value.trim();
  if (!x) {
    return 0n;
  }
  return BigInt(x);
}
