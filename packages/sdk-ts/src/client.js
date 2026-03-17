"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.WalletSdkClient = void 0;
class WalletSdkClient {
    constructor(options) {
        this.requestSeq = 1;
        this.endpoint = options.endpoint;
        this.headers = options.headers ?? {};
    }
    emitProgress(handler, event) {
        if (!handler) {
            return;
        }
        handler({
            ...event,
            timestampMs: Date.now()
        });
    }
    newFlowId(prefix) {
        return `${prefix}-${Date.now()}-${this.requestSeq}`;
    }
    async call(method, params) {
        return this.callWithProgress(method, params, undefined);
    }
    async callWithProgress(method, params, onProgress) {
        const flowId = this.newFlowId("query");
        this.emitProgress(onProgress, {
            flowId,
            kind: "query",
            stage: "start",
            percent: 0,
            method
        });
        const request = {
            jsonrpc: "2.0",
            id: this.requestSeq++,
            method,
            params
        };
        this.emitProgress(onProgress, {
            flowId,
            kind: "query",
            stage: "request_sent",
            percent: 30,
            method
        });
        const resp = await fetch(this.endpoint, {
            method: "POST",
            headers: {
                "content-type": "application/json",
                ...this.headers
            },
            body: JSON.stringify(request)
        });
        const body = (await resp.json());
        this.emitProgress(onProgress, {
            flowId,
            kind: "query",
            stage: "response_received",
            percent: 80,
            method
        });
        if (body.error) {
            this.emitProgress(onProgress, {
                flowId,
                kind: "query",
                stage: "failed",
                percent: 100,
                method,
                message: `RPC ${body.error.code}: ${body.error.message}`,
                data: body.error
            });
            throw new Error(`RPC ${body.error.code}: ${body.error.message}`);
        }
        this.emitProgress(onProgress, {
            flowId,
            kind: "query",
            stage: "done",
            percent: 100,
            method
        });
        return body.result;
    }
    async batch(requests) {
        const payload = requests.map((r) => ({
            jsonrpc: "2.0",
            id: this.requestSeq++,
            method: r.method,
            params: r.params
        }));
        const resp = await fetch(this.endpoint, {
            method: "POST",
            headers: {
                "content-type": "application/json",
                ...this.headers
            },
            body: JSON.stringify(payload)
        });
        const body = (await resp.json());
        const index = new Map(body.map((x) => [x.id, x]));
        return payload.map((req) => {
            const item = index.get(req.id);
            if (!item) {
                throw new Error(`RPC batch missing response for id=${String(req.id)}`);
            }
            if (item.error) {
                throw new Error(`RPC ${item.error.code}: ${item.error.message}`);
            }
            return item.result;
        });
    }
    async getSurfaceMap() {
        return this.call("novovm_getSurfaceMap", {});
    }
    async getMethodDomain(method) {
        const out = await this.call("novovm_getMethodDomain", {
            method
        });
        const domain = out?.domain ?? "unknown";
        if (domain === "novovm_mainnet" || domain === "evm_plugin") {
            return domain;
        }
        return "unknown";
    }
    // EVM plugin compatibility shortcuts
    async ethChainId() {
        return this.call("eth_chainId", []);
    }
    async ethBlockNumber() {
        return this.call("eth_blockNumber", []);
    }
    async ethGetBalance(address, blockTag = "latest") {
        return this.call("eth_getBalance", [address, blockTag]);
    }
    async ethSendRawTransaction(rawTx) {
        return this.call("eth_sendRawTransaction", [rawTx]);
    }
    // WEB3003 DAO
    async web3003ListProposals(input) {
        return this.call("web3003_listProposals", [input ?? {}]);
    }
    async web3003GetProposal(proposalId) {
        return this.call("web3003_getProposal", [{ proposal_id: proposalId }]);
    }
    async web3003CastVote(input) {
        return this.call("web3003_castVote", [
            {
                proposal_id: input.proposalId,
                voter: input.voter,
                vote: input.vote,
                weight: input.weight
            }
        ]);
    }
    async web3003GetVoteReceipt(proposalId, voter) {
        return this.call("web3003_getVoteReceipt", [
            { proposal_id: proposalId, voter }
        ]);
    }
    // WEB3009 DEX (AMM atomic swap)
    async web3009GetPoolState(poolId) {
        return this.call("web3009_getPoolState", [{ pool_id: poolId }]);
    }
    async web3009QuoteSwap(input) {
        return this.call("web3009_quoteSwap", [
            {
                pool_id: input.poolId,
                token_in: input.tokenIn,
                token_out: input.tokenOut,
                amount_in: input.amountIn,
                slippage_bps: input.slippageBps
            }
        ]);
    }
    async web3009BuildAtomicSwap(input) {
        return this.call("web3009_buildAtomicSwap", [
            {
                uca_id: input.ucaId,
                pool_id: input.poolId,
                token_in: input.tokenIn,
                token_out: input.tokenOut,
                amount_in: input.amountIn,
                min_amount_out: input.minAmountOut,
                deadline_unix: input.deadlineUnix
            }
        ]);
    }
    async web3009ExecuteAtomicSwap(input) {
        return this.call("web3009_executeAtomicSwap", [
            { signed_intent: input.signedIntent, broadcast: input.broadcast ?? true }
        ]);
    }
    // Dual-track price display
    async getDualTrackPrice(symbolOrPair) {
        return this.call("novovm_getDualTrackPrice", [{ symbol_or_pair: symbolOrPair }]);
    }
    async getDualTrackPrices(symbolOrPairs) {
        return this.call("novovm_getDualTrackPrices", [{ symbols_or_pairs: symbolOrPairs }]);
    }
    // Multi-currency query/transfer (mainnet + plugin + external tool layer)
    async walletGetPortfolio(input) {
        return this.call("wallet_getPortfolio", [input]);
    }
    async walletGetAssetBalance(input) {
        return this.call("wallet_getAssetBalance", [input]);
    }
    async walletBuildAssetTransfer(input) {
        return this.call("wallet_buildAssetTransfer", [input]);
    }
    async walletSubmitAssetTransfer(input) {
        return this.call("wallet_submitAssetTransfer", [input]);
    }
    async walletTransferWithSigner(input) {
        const flowId = this.newFlowId("tx");
        const onProgress = input.onProgress;
        this.emitProgress(onProgress, {
            flowId,
            kind: "tx",
            stage: "start",
            percent: 0,
            method: "wallet_transferWithSigner",
            data: { domain: input.transfer.domain, chain: input.transfer.chain }
        });
        this.emitProgress(onProgress, {
            flowId,
            kind: "tx",
            stage: "request_sent",
            percent: 12,
            method: "wallet_buildAssetTransfer"
        });
        const built = await this.walletBuildAssetTransfer(input.transfer);
        this.emitProgress(onProgress, {
            flowId,
            kind: "tx",
            stage: "response_received",
            percent: 28,
            method: "wallet_buildAssetTransfer",
            data: built
        });
        this.emitProgress(onProgress, {
            flowId,
            kind: "tx",
            stage: "request_sent",
            percent: 42,
            method: "signer.signTransfer",
            data: { signIntentId: built.signIntentId }
        });
        const sign = await input.signer.signTransfer({
            domain: built.domain,
            chain: built.chain,
            unsignedPayload: built.unsignedPayload,
            signIntentId: built.signIntentId,
            transfer: input.transfer
        });
        if (!sign?.signedPayload) {
            this.emitProgress(onProgress, {
                flowId,
                kind: "tx",
                stage: "failed",
                percent: 100,
                method: "signer.signTransfer",
                message: "signer did not return signedPayload"
            });
            throw new Error("signer did not return signedPayload");
        }
        this.emitProgress(onProgress, {
            flowId,
            kind: "tx",
            stage: "response_received",
            percent: 58,
            method: "signer.signTransfer",
            data: { signerMode: sign.signerMode, signature: sign.signature }
        });
        this.emitProgress(onProgress, {
            flowId,
            kind: "tx",
            stage: "request_sent",
            percent: 70,
            method: "wallet_submitAssetTransfer"
        });
        const submit = await this.walletSubmitAssetTransfer({
            domain: built.domain,
            chain: built.chain,
            signedPayload: sign.signedPayload
        });
        this.emitProgress(onProgress, {
            flowId,
            kind: "tx",
            stage: "submitted",
            percent: 78,
            method: "wallet_submitAssetTransfer",
            data: submit
        });
        if (!input.waitForFinal || !submit.txHash) {
            this.emitProgress(onProgress, {
                flowId,
                kind: "tx",
                stage: "done",
                percent: 100,
                method: "wallet_transferWithSigner"
            });
            return { built, sign, submit };
        }
        const pollIntervalMs = input.pollIntervalMs ?? 1500;
        const maxPolls = input.maxPolls ?? 40;
        for (let i = 0; i < maxPolls; i++) {
            await new Promise((resolve) => setTimeout(resolve, pollIntervalMs));
            const status = await this.walletGetAssetTxStatus({
                domain: built.domain,
                chain: built.chain,
                txHash: submit.txHash
            });
            const statusLower = status.status.toLowerCase();
            this.emitProgress(onProgress, {
                flowId,
                kind: "tx",
                stage: "polling",
                percent: Math.min(95, 80 + i),
                method: "wallet_getAssetTxStatus",
                data: status
            });
            if (statusLower === "confirmed" ||
                statusLower === "success" ||
                statusLower === "finalized" ||
                statusLower === "onchain" ||
                statusLower === "accepted") {
                this.emitProgress(onProgress, {
                    flowId,
                    kind: "tx",
                    stage: "confirmed",
                    percent: 100,
                    method: "wallet_getAssetTxStatus",
                    data: status
                });
                return { built, sign, submit, finalStatus: status };
            }
            if (statusLower === "failed" ||
                statusLower === "reverted" ||
                statusLower === "dropped" ||
                statusLower === "rejected") {
                this.emitProgress(onProgress, {
                    flowId,
                    kind: "tx",
                    stage: "failed",
                    percent: 100,
                    method: "wallet_getAssetTxStatus",
                    data: status
                });
                throw new Error(`transaction failed: ${status.status}`);
            }
        }
        this.emitProgress(onProgress, {
            flowId,
            kind: "tx",
            stage: "failed",
            percent: 100,
            method: "wallet_getAssetTxStatus",
            message: "transaction tracking timeout"
        });
        throw new Error("transaction tracking timeout");
    }
    async walletSubmitAssetTransferWithProgress(input) {
        const flowId = this.newFlowId("tx");
        const onProgress = input.onProgress;
        this.emitProgress(onProgress, {
            flowId,
            kind: "tx",
            stage: "start",
            percent: 0,
            method: "wallet_submitAssetTransfer",
            data: { domain: input.domain, chain: input.chain }
        });
        const submit = await this.call("wallet_submitAssetTransfer", [
            {
                domain: input.domain,
                chain: input.chain,
                signedPayload: input.signedPayload
            }
        ]);
        this.emitProgress(onProgress, {
            flowId,
            kind: "tx",
            stage: "submitted",
            percent: 35,
            method: "wallet_submitAssetTransfer",
            data: submit
        });
        if (!input.waitForFinal || !submit.txHash) {
            this.emitProgress(onProgress, {
                flowId,
                kind: "tx",
                stage: "done",
                percent: 100,
                method: "wallet_submitAssetTransfer"
            });
            return { submit };
        }
        const pollIntervalMs = input.pollIntervalMs ?? 1500;
        const maxPolls = input.maxPolls ?? 40;
        for (let i = 0; i < maxPolls; i++) {
            await new Promise((resolve) => setTimeout(resolve, pollIntervalMs));
            const status = await this.walletGetAssetTxStatus({
                domain: input.domain,
                chain: input.chain,
                txHash: submit.txHash
            });
            const statusLower = status.status.toLowerCase();
            const percent = Math.min(95, 40 + i);
            this.emitProgress(onProgress, {
                flowId,
                kind: "tx",
                stage: "polling",
                percent,
                method: "wallet_getAssetTxStatus",
                data: status
            });
            if (statusLower === "confirmed" ||
                statusLower === "success" ||
                statusLower === "finalized" ||
                statusLower === "onchain" ||
                statusLower === "accepted") {
                this.emitProgress(onProgress, {
                    flowId,
                    kind: "tx",
                    stage: "confirmed",
                    percent: 100,
                    method: "wallet_getAssetTxStatus",
                    data: status
                });
                return { submit, finalStatus: status };
            }
            if (statusLower === "failed" ||
                statusLower === "reverted" ||
                statusLower === "dropped" ||
                statusLower === "rejected") {
                this.emitProgress(onProgress, {
                    flowId,
                    kind: "tx",
                    stage: "failed",
                    percent: 100,
                    method: "wallet_getAssetTxStatus",
                    data: status
                });
                throw new Error(`transaction failed: ${status.status}`);
            }
        }
        this.emitProgress(onProgress, {
            flowId,
            kind: "tx",
            stage: "failed",
            percent: 100,
            method: "wallet_getAssetTxStatus",
            message: "transaction tracking timeout"
        });
        throw new Error("transaction tracking timeout");
    }
    async walletGetAssetTxStatus(input) {
        return this.call("wallet_getAssetTxStatus", [input]);
    }
    // External chain tool (for non-hosted chains)
    async walletExtGetBalance(input) {
        return this.call("wallet_ext_getBalance", [input]);
    }
    async walletExtBuildUnsignedTransfer(input) {
        return this.call("wallet_ext_buildUnsignedTransfer", [input]);
    }
    async walletExtBroadcastSignedTx(input) {
        return this.call("wallet_ext_broadcastSignedTx", [input]);
    }
    // Core SDK auto-upgrade control plane
    async sdkGetUpgradePolicy() {
        return this.call("sdk_getUpgradePolicy", []);
    }
    async sdkSetUpgradePolicy(policy) {
        return this.call("sdk_setUpgradePolicy", [policy]);
    }
    async sdkGetCurrentVersions() {
        return this.call("sdk_getCurrentVersions", []);
    }
    async sdkCheckForUpdate(channel) {
        return this.call("sdk_checkForUpdate", [{ channel }]);
    }
    async sdkApplyUpdate(input) {
        return this.call("sdk_applyUpdate", [input]);
    }
    // UCA + Persona account graph
    async walletCreateUca(input) {
        return this.call("wallet_createUca", [input ?? {}]);
    }
    async walletGetUca(input) {
        return this.call("wallet_getUca", [input]);
    }
    async walletListUcas(input) {
        return this.call("wallet_listUcas", [input ?? {}]);
    }
    async walletUpdateUca(input) {
        return this.call("wallet_updateUca", [input]);
    }
    async walletDeleteUca(input) {
        return this.call("wallet_deleteUca", [input]);
    }
    async walletBindPersona(input) {
        return this.call("wallet_bindPersona", [input]);
    }
    async walletUnbindPersona(input) {
        return this.call("wallet_unbindPersona", [input]);
    }
    async walletSetDefaultPersona(input) {
        return this.call("wallet_setDefaultPersona", [input]);
    }
    async walletGetPersona(input) {
        return this.call("wallet_getPersona", [input]);
    }
    async walletListPersonas(input) {
        return this.call("wallet_listPersonas", [input ?? {}]);
    }
    async walletResolveUcaByPersona(input) {
        return this.call("wallet_resolveUcaByPersona", [input]);
    }
    // Key manager (auto + manual + encrypted store)
    async walletGenerateKey(input) {
        return this.call("wallet_generateKey", [input]);
    }
    async walletImportKey(input) {
        return this.call("wallet_importKey", [input]);
    }
    async walletListKeys(input) {
        return this.call("wallet_listKeys", [input ?? {}]);
    }
    async walletGetKeyMeta(input) {
        return this.call("wallet_getKeyMeta", [input]);
    }
    async walletSetDefaultKey(input) {
        return this.call("wallet_setDefaultKey", [input]);
    }
    async walletDeleteKey(input) {
        return this.call("wallet_deleteKey", [input]);
    }
    async walletRotateKey(input) {
        return this.call("wallet_rotateKey", [input]);
    }
    async walletExportKeyBackup(input) {
        return this.call("wallet_exportKeyBackup", [input]);
    }
    async walletImportKeyBackup(input) {
        return this.call("wallet_importKeyBackup", [input]);
    }
    // Unified user identity (optional KYC, not mandatory)
    async userRegister(input) {
        return this.call("wallet_userRegister", [input]);
    }
    async userGetProfile(input) {
        return this.call("wallet_userGetProfile", [input]);
    }
    async userUpdateProfile(input) {
        return this.call("wallet_userUpdateProfile", [input]);
    }
    async userSetKycPreference(input) {
        return this.call("wallet_userSetKycPreference", [input]);
    }
    async userChangePassword(input) {
        return this.call("wallet_userChangePassword", [input]);
    }
    // Local data privacy protection (AEAD / privacy commitment / ZK optional)
    async sdkGetLocalDataProtectionPolicy(input) {
        return this.call("sdk_getLocalDataProtectionPolicy", [input ?? {}]);
    }
    async sdkSetLocalDataProtectionPolicy(input) {
        return this.call("sdk_setLocalDataProtectionPolicy", [input]);
    }
    async sdkProtectLocalData(input) {
        return this.call("sdk_protectLocalData", [input]);
    }
    async sdkRecoverLocalData(input) {
        return this.call("sdk_recoverLocalData", [input]);
    }
    async sdkGetLocalDataSeal(input) {
        return this.call("sdk_getLocalDataSeal", [input]);
    }
    async sdkGenerateLocalDataZkProof(input) {
        return this.call("sdk_generateLocalDataZkProof", [input]);
    }
    async sdkVerifyLocalDataZkProof(input) {
        return this.call("sdk_verifyLocalDataZkProof", [input]);
    }
}
exports.WalletSdkClient = WalletSdkClient;
