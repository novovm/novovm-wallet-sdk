"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.mapProgressEventToUiState = mapProgressEventToUiState;
function mapProgressEventToUiState(event) {
    const percent = clampPercent(event.percent);
    const stage = event.stage;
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
function isBuildStage(method) {
    const x = (method ?? "").toLowerCase();
    return x.includes("build");
}
function isSignStage(method) {
    const x = (method ?? "").toLowerCase();
    return x.includes("signer.signtransfer") || x.includes("sign");
}
function isSubmitStage(method) {
    const x = (method ?? "").toLowerCase();
    return x.includes("submit");
}
function clampPercent(x) {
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
