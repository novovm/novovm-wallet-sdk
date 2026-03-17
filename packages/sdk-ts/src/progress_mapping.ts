import { ProgressEvent } from "./types";
import {
  CanonicalTxStatus,
  canonicalTxStatusLabel,
  mapRawTxStatusToCanonical
} from "./tx_status_mapping";

export type UiProgressPhase =
  | "preparing"
  | "signing"
  | "submitting"
  | "confirming"
  | "success"
  | "failed"
  | "unknown";

export interface UiProgressState {
  phase: UiProgressPhase;
  label: string;
  percent: number;
  done: boolean;
  failed: boolean;
}

export function mapProgressEventToUiState(event: ProgressEvent): UiProgressState {
  const percent = clampPercent(event.percent);
  const stage = event.stage;
  const statusDriven = mapStatusDrivenUiState(event, percent);
  if (statusDriven) {
    return statusDriven;
  }
  if (stage === "failed") {
    return {
      phase: "failed",
      label: "Transaction failed",
      percent: 100,
      done: true,
      failed: true
    };
  }
  if (stage === "done" || stage === "confirmed") {
    return {
      phase: "success",
      label: "Transaction confirmed",
      percent: 100,
      done: true,
      failed: false
    };
  }
  if (stage === "start") {
    return {
      phase: "preparing",
      label: "Preparing request",
      percent,
      done: false,
      failed: false
    };
  }
  if (stage === "request_sent" || stage === "response_received") {
    if (isSignStage(event.method)) {
      return {
        phase: "signing",
        label: "Signing transaction",
        percent,
        done: false,
        failed: false
      };
    }
    if (isBuildStage(event.method)) {
      return {
        phase: "preparing",
        label: "Building transaction",
        percent,
        done: false,
        failed: false
      };
    }
    if (isSubmitStage(event.method)) {
      return {
        phase: "submitting",
        label: "Submitting transaction",
        percent,
        done: false,
        failed: false
      };
    }
  }
  if (stage === "submitted") {
    return {
      phase: "submitting",
      label: "Transaction submitted",
      percent,
      done: false,
      failed: false
    };
  }
  if (stage === "polling") {
    return {
      phase: "confirming",
      label: "Waiting confirmation",
      percent,
      done: false,
      failed: false
    };
  }
  return {
    phase: "unknown",
    label: "Processing",
    percent,
    done: false,
    failed: false
  };
}

function mapStatusDrivenUiState(
  event: ProgressEvent,
  percent: number
): UiProgressState | undefined {
  const status = extractStatusSnapshot(event.data);
  if (!status) {
    return undefined;
  }
  const canonical = mapRawTxStatusToCanonical({
    status: status.status,
    receipt: status.receipt
  });
  return mapCanonicalToUiState(canonical, percent);
}

function mapCanonicalToUiState(
  canonical: CanonicalTxStatus,
  percent: number
): UiProgressState {
  if (canonical === "confirmed") {
    return {
      phase: "success",
      label: canonicalTxStatusLabel(canonical),
      percent: 100,
      done: true,
      failed: false
    };
  }
  if (canonical === "failed") {
    return {
      phase: "failed",
      label: canonicalTxStatusLabel(canonical),
      percent: 100,
      done: true,
      failed: true
    };
  }
  if (canonical === "submitted") {
    return {
      phase: "submitting",
      label: canonicalTxStatusLabel(canonical),
      percent,
      done: false,
      failed: false
    };
  }
  if (canonical === "pending" || canonical === "confirming") {
    return {
      phase: "confirming",
      label: canonicalTxStatusLabel(canonical),
      percent,
      done: false,
      failed: false
    };
  }
  return {
    phase: "unknown",
    label: canonicalTxStatusLabel(canonical),
    percent,
    done: false,
    failed: false
  };
}

function extractStatusSnapshot(data: unknown): { status?: string; receipt?: unknown } | undefined {
  if (!data || typeof data !== "object") {
    return undefined;
  }
  const x = data as Record<string, unknown>;
  if (typeof x.status === "string" || x.receipt !== undefined) {
    return {
      status: typeof x.status === "string" ? x.status : undefined,
      receipt: x.receipt
    };
  }
  return undefined;
}

function isBuildStage(method?: string): boolean {
  const x = (method ?? "").toLowerCase();
  return x.includes("build");
}

function isSignStage(method?: string): boolean {
  const x = (method ?? "").toLowerCase();
  return x.includes("signer.signtransfer") || x.includes("sign");
}

function isSubmitStage(method?: string): boolean {
  const x = (method ?? "").toLowerCase();
  return x.includes("submit");
}

function clampPercent(x: number): number {
  if (!Number.isFinite(x)) {
    return 0;
  }
  if (x < 0) {
    return 0;
  }
  if (x > 100) {
    return 100;
  }
  return Math.round(x);
}
