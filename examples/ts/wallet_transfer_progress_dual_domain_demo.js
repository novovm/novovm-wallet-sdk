"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const src_1 = require("../../packages/sdk-ts/src");
class DualDomainDemoClient extends src_1.WalletSdkClient {
    constructor() {
        super({ endpoint: "http://127.0.0.1:0" });
        this.txStatusRound = 0;
    }
    async walletBuildAssetTransfer(input) {
        return {
            domain: input.domain,
            chain: input.chain,
            unsignedPayload: JSON.stringify({
                kind: "transfer_v1",
                standard: input.standard,
                assetId: input.assetId,
                from: input.from,
                to: input.to,
                amount: input.amount
            }),
            signIntentId: `intent_${input.domain}_${Date.now()}`
        };
    }
    async walletSubmitAssetTransfer(input) {
        this.txStatusRound = 0;
        return {
            txHash: `0xdemo_${input.domain}_${Date.now().toString(16)}`,
            status: "submitted",
            domain: input.domain,
            chain: input.chain
        };
    }
    async walletGetAssetTxStatus(_input) {
        this.txStatusRound += 1;
        if (this.txStatusRound < 2) {
            return { status: "pending" };
        }
        return {
            status: "confirmed",
            receipt: {
                blockNumber: "0x123456",
                status: "0x1"
            }
        };
    }
}
async function main() {
    const client = new DualDomainDemoClient();
    const keyManager = new src_1.KeyManager();
    await keyManager.generateKey({
        ucaId: "uca_demo_dual_progress",
        domain: "evm_plugin",
        chainId: "eip155:1",
        algorithm: "secp256k1",
        label: "progress_evm_key",
        setDefault: true,
        password: "Password_123"
    });
    await keyManager.generateKey({
        ucaId: "uca_demo_dual_progress",
        domain: "novovm_mainnet",
        chainId: "novovm:mainnet",
        algorithm: "ed25519",
        label: "progress_novovm_key",
        setDefault: true,
        password: "Password_123"
    });
    const signer = (0, src_1.createTransferSignerFromKeyManager)({
        keyManager,
        passwordProvider: () => "Password_123",
        preferAoem: false
    });
    const evmTransfer = {
        domain: "evm_plugin",
        chain: "eip155:1",
        standard: "erc20",
        assetId: "USDT",
        from: "0x1111111111111111111111111111111111111111",
        to: "0x2222222222222222222222222222222222222222",
        amount: "1000000"
    };
    const novovmTransfer = {
        domain: "novovm_mainnet",
        chain: "novovm:mainnet",
        standard: "web30",
        assetId: "SVM",
        from: "novovm1demoaccount0001",
        to: "novovm1demoreceiver0001",
        amount: "5000000000"
    };
    const evmSummary = await runTransfer(client, signer, evmTransfer, "EVM");
    const novovmSummary = await runTransfer(client, signer, novovmTransfer, "NOVOVM");
    console.log("dual_domain_progress_summary:");
    console.log(JSON.stringify({
        evm: evmSummary,
        novovm: novovmSummary
    }, null, 2));
}
async function runTransfer(client, signer, transfer, tag) {
    const phases = [];
    const result = await client.walletTransferWithSigner({
        transfer,
        signer,
        waitForFinal: true,
        pollIntervalMs: 20,
        maxPolls: 10,
        onProgress: (event) => {
            const ui = (0, src_1.mapProgressEventToUiState)(event);
            const line = `[${tag}] ${event.stage}@${event.percent}% -> ${ui.phase}`;
            phases.push(ui.phase);
            console.log(line);
        }
    });
    return {
        txHash: result.submit.txHash,
        finalStatus: result.finalStatus?.status,
        phases: dedupeKeepOrder(phases)
    };
}
function dedupeKeepOrder(values) {
    const out = [];
    const seen = new Set();
    for (const v of values) {
        if (seen.has(v)) {
            continue;
        }
        seen.add(v);
        out.push(v);
    }
    return out;
}
main().catch((err) => {
    console.error(err);
});
