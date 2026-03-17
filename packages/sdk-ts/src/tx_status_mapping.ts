export type CanonicalTxStatus =
  | "unknown"
  | "submitted"
  | "pending"
  | "confirming"
  | "confirmed"
  | "failed";

export interface RawTxStatusInput {
  status?: string;
  receipt?: unknown;
}

export function mapRawTxStatusToCanonical(input: RawTxStatusInput): CanonicalTxStatus {
  const normalized = normalizeStatus(input.status);
  if (!normalized) {
    return inferByReceipt(input.receipt);
  }

  if (SUCCESS_SET.has(normalized)) {
    return "confirmed";
  }
  if (FAILED_SET.has(normalized)) {
    return "failed";
  }
  if (PENDING_SET.has(normalized)) {
    return "pending";
  }
  if (SUBMITTED_SET.has(normalized)) {
    return "submitted";
  }
  if (CONFIRMING_SET.has(normalized)) {
    return "confirming";
  }
  return inferByReceipt(input.receipt);
}

export function canonicalTxStatusLabel(status: CanonicalTxStatus): string {
  switch (status) {
    case "submitted":
      return "Transaction submitted";
    case "pending":
      return "Waiting mempool inclusion";
    case "confirming":
      return "Waiting confirmation";
    case "confirmed":
      return "Transaction confirmed";
    case "failed":
      return "Transaction failed";
    default:
      return "Unknown status";
  }
}

function inferByReceipt(receipt: unknown): CanonicalTxStatus {
  if (!receipt || typeof receipt !== "object") {
    return "unknown";
  }
  const x = receipt as Record<string, unknown>;
  const receiptStatus = normalizeReceiptStatus(x.status);
  if (receiptStatus === true) {
    return "confirmed";
  }
  if (receiptStatus === false) {
    return "failed";
  }
  if (x.blockNumber !== undefined && x.blockNumber !== null) {
    return "confirmed";
  }
  return "unknown";
}

function normalizeReceiptStatus(v: unknown): boolean | undefined {
  if (typeof v === "boolean") {
    return v;
  }
  if (typeof v === "number") {
    if (v === 1) {
      return true;
    }
    if (v === 0) {
      return false;
    }
    return undefined;
  }
  if (typeof v !== "string") {
    return undefined;
  }
  const x = v.trim().toLowerCase();
  if (x === "0x1" || x === "1" || x === "success" || x === "ok") {
    return true;
  }
  if (x === "0x0" || x === "0" || x === "failed" || x === "error") {
    return false;
  }
  return undefined;
}

function normalizeStatus(v: unknown): string {
  if (typeof v !== "string") {
    return "";
  }
  return v.trim().toLowerCase();
}

const SUCCESS_SET = new Set<string>([
  "confirmed",
  "success",
  "succeeded",
  "finalized",
  "onchain",
  "accepted",
  "included",
  "mined",
  "executed"
]);

const FAILED_SET = new Set<string>([
  "failed",
  "reverted",
  "dropped",
  "rejected",
  "invalid",
  "timeout",
  "expired",
  "error"
]);

const PENDING_SET = new Set<string>([
  "pending",
  "queued",
  "mempool",
  "propagated",
  "broadcasted",
  "broadcasting"
]);

const SUBMITTED_SET = new Set<string>([
  "submitted",
  "sent",
  "published"
]);

const CONFIRMING_SET = new Set<string>([
  "confirming",
  "verifying",
  "committing"
]);
