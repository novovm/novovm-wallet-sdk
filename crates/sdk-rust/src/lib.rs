#![forbid(unsafe_code)]
#![allow(clippy::too_many_arguments)]

pub mod local_security;
pub mod update_engine;

use crate::local_security::{
    ChangePasswordRequest, GenerateZkProofRequest, KycMode, LocalDataProtectionPolicy,
    LocalSecurityManager, ProtectLocalDataRequest, RecoverLocalDataRequest, RegisterUserRequest,
    UpdateUserProfileRequest, VerifyZkProofRequest, ZkProofBundle,
};
use anyhow::{bail, Context, Result};
use base64::engine::general_purpose::STANDARD as BASE64_STANDARD;
use base64::Engine as _;
use novovm_key_sdk_lite_rust::{
    sign_intent_via_airgap_qr_shards, sign_intent_via_usb_session, KeyLiteSigner,
    LiteAssetRef as KeyLiteAssetRef, QrFramesBridge, SignIntentV1 as KeyLiteSignIntentV1,
    SignResultV1 as KeyLiteSignResultV1, UsbSessionBridge,
};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use sha2::{Digest, Sha256};
use std::thread;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

#[derive(Debug, Clone)]
pub struct WalletSdkClient {
    endpoint: String,
    id_seq: u64,
    retry_policy: RetryPolicy,
    circuit_breaker_policy: CircuitBreakerPolicy,
    consecutive_failures: u32,
    circuit_open_until_ms: u128,
    local_security: Option<LocalSecurityManager>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RetryPolicy {
    pub max_attempts: u32,
    pub base_delay_ms: u64,
    pub max_delay_ms: u64,
    pub retryable_status_codes: Vec<u16>,
}

impl Default for RetryPolicy {
    fn default() -> Self {
        Self {
            max_attempts: 2,
            base_delay_ms: 150,
            max_delay_ms: 1_500,
            retryable_status_codes: vec![408, 425, 429, 500, 502, 503, 504],
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CircuitBreakerPolicy {
    pub failure_threshold: u32,
    pub open_ms: u64,
}

impl Default for CircuitBreakerPolicy {
    fn default() -> Self {
        Self {
            failure_threshold: 5,
            open_ms: 10_000,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WalletTransferInput {
    pub domain: String,
    pub chain: String,
    pub standard: String,
    pub asset_id: String,
    pub from: String,
    pub to: String,
    pub amount: String,
    pub memo: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TransferSignRequest {
    pub domain: String,
    pub chain: String,
    pub unsigned_payload: String,
    pub sign_intent_id: Option<String>,
    pub transfer: WalletTransferInput,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TransferSignResult {
    pub signed_payload: String,
    pub signer_mode: Option<String>,
    pub signature: Option<String>,
    pub sign_meta: Option<Value>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProgressEvent {
    pub flow_id: String,
    pub kind: String,
    pub stage: String,
    pub percent: u8,
    pub method: Option<String>,
    pub message: Option<String>,
    pub timestamp_ms: u128,
    pub data: Option<Value>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum CanonicalTxStatus {
    Unknown,
    Submitted,
    Pending,
    Confirming,
    Confirmed,
    Failed,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TxStatusSummary {
    pub raw_status: String,
    pub canonical_status: CanonicalTxStatus,
    pub status_label: String,
    pub receipt: Option<Value>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TxStatusEvent {
    pub flow_id: String,
    pub domain: String,
    pub chain: String,
    pub tx_hash: String,
    pub raw_status: String,
    pub canonical_status: CanonicalTxStatus,
    pub status_label: String,
    pub receipt: Option<Value>,
    pub timestamp_ms: u128,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WalletSubmitWithProgressResult {
    pub submit: Value,
    pub submit_status_summary: TxStatusSummary,
    pub final_status: Option<Value>,
    pub final_status_summary: Option<TxStatusSummary>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WalletTransferWithSignerResult {
    pub built: Value,
    pub sign_request: Value,
    pub signed_payload: String,
    pub submit: Value,
    pub submit_status_summary: TxStatusSummary,
    pub final_status: Option<Value>,
    pub final_status_summary: Option<TxStatusSummary>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EvmFeeSuggestion {
    pub gas_limit: String,
    pub max_fee_per_gas: String,
    pub max_priority_fee_per_gas: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EvmUnsignedTransfer {
    pub tx_type: String,
    pub chain_id: String,
    pub nonce: String,
    pub to: String,
    pub value: String,
    pub gas: String,
    pub max_fee_per_gas: String,
    pub max_priority_fee_per_gas: String,
    pub data: String,
    pub from: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EvmUnsignedTransferInput {
    pub from: Option<String>,
    pub to: String,
    pub amount_wei: String,
    pub nonce: Option<String>,
    pub chain_id: Option<String>,
    pub gas_limit: Option<String>,
    pub max_fee_per_gas: Option<String>,
    pub max_priority_fee_per_gas: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EvmBroadcastResult {
    pub tx_hash: String,
    pub status: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EvmTxStatusResult {
    pub status: String,
    pub receipt: Option<Value>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BtcFeeSuggestion {
    pub target_blocks: u32,
    pub fee_rate_btc_per_kvb: String,
    pub fee_rate_sat_per_vb: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BtcUnsignedTransferInput {
    pub to_address: String,
    pub amount_sats: String,
    pub change_address: Option<String>,
    pub fee_rate_sat_per_vb: Option<String>,
    pub locktime: Option<u32>,
    pub lock_unspents: Option<bool>,
    pub replaceable: Option<bool>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BtcUnsignedTransfer {
    pub psbt: String,
    pub fee_sats: Option<String>,
    pub change_position: Option<i64>,
    pub warnings: Option<Vec<String>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BtcBroadcastResult {
    pub txid: String,
    pub status: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BtcTxStatusResult {
    pub status: String,
    pub tx: Option<Value>,
    pub mempool: Option<Value>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SolanaFeeSuggestion {
    pub lamports_per_signature: String,
    pub recent_blockhash: Option<String>,
    pub last_valid_block_height: Option<u64>,
    pub prioritization_fee_lamports: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SolanaUnsignedTransferInput {
    pub from_pubkey: String,
    pub to_pubkey: String,
    pub lamports: String,
    pub recent_blockhash: Option<String>,
    pub fee_payer: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SolanaUnsignedTransfer {
    pub fee_payer: String,
    pub recent_blockhash: String,
    pub instructions: Vec<Value>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SolanaBroadcastResult {
    pub signature: String,
    pub status: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SolanaTxStatusResult {
    pub status: String,
    pub signature_status: Option<Value>,
    pub transaction: Option<Value>,
}

#[derive(Debug, Clone)]
pub struct ExternalEvmRpcConnector {
    endpoint: String,
    id_seq: u64,
}

#[derive(Debug, Clone)]
pub struct ExternalBtcRpcConnector {
    endpoint: String,
    id_seq: u64,
    auth_header: Option<String>,
}

#[derive(Debug, Clone)]
pub struct ExternalSolanaRpcConnector {
    endpoint: String,
    id_seq: u64,
    commitment: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ExternalConnectorKind {
    Evm,
    Btc,
    Solana,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExternalBalanceInput {
    pub connector: ExternalConnectorKind,
    pub chain: String,
    pub asset_id: String,
    pub owner: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExternalBalanceResult {
    pub amount: String,
    pub raw: Option<Value>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExternalUnsignedTransferInput {
    pub connector: ExternalConnectorKind,
    pub chain: String,
    pub asset_id: String,
    pub from: String,
    pub to: String,
    pub amount: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExternalUnsignedTransferResult {
    pub connector: ExternalConnectorKind,
    pub chain: String,
    pub payload_format: String,
    pub unsigned_payload: String,
    pub sign_intent_id: String,
    pub raw: Option<Value>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExternalBroadcastInput {
    pub connector: ExternalConnectorKind,
    pub chain: String,
    pub signed_payload: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExternalBroadcastStatus {
    pub connector: ExternalConnectorKind,
    pub chain: String,
    pub tx_hash: String,
    pub status: String,
    pub raw: Option<Value>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExternalTxStatusInput {
    pub connector: ExternalConnectorKind,
    pub chain: String,
    pub tx_hash: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExternalTxStatusSummary {
    pub connector: ExternalConnectorKind,
    pub chain: String,
    pub tx_hash: String,
    pub status: String,
    pub receipt: Option<Value>,
    pub raw: Option<Value>,
}

#[derive(Debug, Clone, Default)]
pub struct ExternalAssetRouter {
    pub evm: Option<ExternalEvmRpcConnector>,
    pub btc: Option<ExternalBtcRpcConnector>,
    pub solana: Option<ExternalSolanaRpcConnector>,
}

pub fn canonical_tx_status_label(status: CanonicalTxStatus) -> &'static str {
    match status {
        CanonicalTxStatus::Submitted => "Transaction submitted",
        CanonicalTxStatus::Pending => "Waiting mempool inclusion",
        CanonicalTxStatus::Confirming => "Waiting confirmation",
        CanonicalTxStatus::Confirmed => "Transaction confirmed",
        CanonicalTxStatus::Failed => "Transaction failed",
        CanonicalTxStatus::Unknown => "Unknown status",
    }
}

pub fn map_raw_tx_status_to_canonical(
    status: Option<&str>,
    receipt: Option<&Value>,
) -> CanonicalTxStatus {
    let normalized = status.unwrap_or_default().trim().to_lowercase();
    if normalized.is_empty() {
        return infer_canonical_by_receipt(receipt);
    }
    if [
        "confirmed",
        "success",
        "succeeded",
        "finalized",
        "onchain",
        "accepted",
        "included",
        "mined",
        "executed",
    ]
    .iter()
    .any(|x| *x == normalized)
    {
        return CanonicalTxStatus::Confirmed;
    }
    if [
        "failed", "reverted", "dropped", "rejected", "invalid", "timeout", "expired", "error",
    ]
    .iter()
    .any(|x| *x == normalized)
    {
        return CanonicalTxStatus::Failed;
    }
    if [
        "pending",
        "queued",
        "mempool",
        "propagated",
        "broadcasted",
        "broadcasting",
    ]
    .iter()
    .any(|x| *x == normalized)
    {
        return CanonicalTxStatus::Pending;
    }
    if ["submitted", "sent", "published"]
        .iter()
        .any(|x| *x == normalized)
    {
        return CanonicalTxStatus::Submitted;
    }
    if ["confirming", "verifying", "committing"]
        .iter()
        .any(|x| *x == normalized)
    {
        return CanonicalTxStatus::Confirming;
    }
    infer_canonical_by_receipt(receipt)
}

fn infer_canonical_by_receipt(receipt: Option<&Value>) -> CanonicalTxStatus {
    let Some(receipt) = receipt else {
        return CanonicalTxStatus::Unknown;
    };

    let receipt_status = normalize_receipt_status(receipt.get("status"));
    if let Some(is_success) = receipt_status {
        return if is_success {
            CanonicalTxStatus::Confirmed
        } else {
            CanonicalTxStatus::Failed
        };
    }

    if receipt.get("blockNumber").is_some() {
        return CanonicalTxStatus::Confirmed;
    }
    CanonicalTxStatus::Unknown
}

fn normalize_receipt_status(status: Option<&Value>) -> Option<bool> {
    let status = status?;
    if let Some(x) = status.as_bool() {
        return Some(x);
    }
    if let Some(x) = status.as_i64() {
        if x == 1 {
            return Some(true);
        }
        if x == 0 {
            return Some(false);
        }
    }
    if let Some(x) = status.as_u64() {
        if x == 1 {
            return Some(true);
        }
        if x == 0 {
            return Some(false);
        }
    }
    if let Some(x) = status.as_str() {
        let x = x.trim().to_lowercase();
        if x == "0x1" || x == "1" || x == "success" || x == "ok" {
            return Some(true);
        }
        if x == "0x0" || x == "0" || x == "failed" || x == "error" {
            return Some(false);
        }
    }
    None
}

#[derive(Debug, Serialize)]
struct JsonRpcRequest<'a> {
    jsonrpc: &'static str,
    id: u64,
    method: &'a str,
    params: Value,
}

#[derive(Debug, Deserialize)]
struct JsonRpcError {
    code: i64,
    message: String,
}

#[derive(Debug, Deserialize)]
struct JsonRpcResponse {
    #[allow(dead_code)]
    jsonrpc: String,
    #[allow(dead_code)]
    id: Value,
    result: Option<Value>,
    error: Option<JsonRpcError>,
}

impl ExternalEvmRpcConnector {
    pub fn new(endpoint: impl Into<String>) -> Self {
        Self {
            endpoint: endpoint.into(),
            id_seq: 1,
        }
    }

    fn call(&mut self, method: &str, params: Value) -> Result<Value> {
        let req = JsonRpcRequest {
            jsonrpc: "2.0",
            id: self.id_seq,
            method,
            params,
        };
        self.id_seq = self.id_seq.saturating_add(1);

        let response = match ureq::post(&self.endpoint)
            .set("content-type", "application/json")
            .send_json(serde_json::to_value(&req).context("serialize request failed")?)
        {
            Ok(resp) => resp,
            Err(ureq::Error::Status(status, resp)) => {
                let body = resp.into_string().unwrap_or_default();
                bail!("http request failed: status={} body={}", status, body);
            }
            Err(err) => {
                bail!("http request transport error: {}", err);
            }
        };

        let body: JsonRpcResponse = response
            .into_json()
            .context("decode json-rpc response failed")?;
        if let Some(err) = body.error {
            bail!("rpc error {}: {}", err.code, err.message);
        }
        Ok(body.result.unwrap_or(Value::Null))
    }

    pub fn eth_chain_id(&mut self) -> Result<String> {
        let out = self.call("eth_chainId", serde_json::json!([]))?;
        Ok(out.as_str().unwrap_or("0x0").to_string())
    }

    pub fn get_balance(&mut self, owner: &str, block_tag: Option<&str>) -> Result<String> {
        let out = self.call(
            "eth_getBalance",
            serde_json::json!([owner, block_tag.unwrap_or("latest")]),
        )?;
        Ok(out.as_str().unwrap_or("0x0").to_string())
    }

    pub fn get_transaction_count(
        &mut self,
        owner: &str,
        block_tag: Option<&str>,
    ) -> Result<String> {
        let out = self.call(
            "eth_getTransactionCount",
            serde_json::json!([owner, block_tag.unwrap_or("pending")]),
        )?;
        Ok(out.as_str().unwrap_or("0x0").to_string())
    }

    pub fn get_fee_suggestion(&mut self) -> Result<EvmFeeSuggestion> {
        let gas_price_hex = self
            .call("eth_gasPrice", serde_json::json!([]))?
            .as_str()
            .unwrap_or("0x0")
            .to_string();
        let tip_hex = self
            .call("eth_maxPriorityFeePerGas", serde_json::json!([]))
            .ok()
            .and_then(|x| x.as_str().map(|s| s.to_string()))
            .unwrap_or_else(|| "0x0".to_string());
        let gas_price = parse_eth_quantity_u128(&gas_price_hex)?;
        let tip = parse_eth_quantity_u128(&tip_hex)?;
        let max_fee = gas_price.saturating_add(tip);
        Ok(EvmFeeSuggestion {
            gas_limit: "0x5208".to_string(),
            max_fee_per_gas: to_eth_quantity(max_fee),
            max_priority_fee_per_gas: to_eth_quantity(tip),
        })
    }

    pub fn build_unsigned_transfer(
        &mut self,
        input: EvmUnsignedTransferInput,
    ) -> Result<EvmUnsignedTransfer> {
        let chain_id =
            normalize_eth_quantity(input.chain_id.as_deref().unwrap_or(&self.eth_chain_id()?))?;
        let nonce = match input.nonce.as_deref() {
            Some(x) => normalize_eth_quantity(x)?,
            None => {
                if let Some(from) = input.from.as_deref() {
                    self.get_transaction_count(from, Some("pending"))?
                } else {
                    "0x0".to_string()
                }
            }
        };
        let fee = self.get_fee_suggestion()?;
        Ok(EvmUnsignedTransfer {
            tx_type: "0x2".to_string(),
            chain_id,
            nonce: normalize_eth_quantity(&nonce)?,
            to: input.to,
            value: normalize_eth_quantity(&input.amount_wei)?,
            gas: normalize_eth_quantity(input.gas_limit.as_deref().unwrap_or(&fee.gas_limit))?,
            max_fee_per_gas: normalize_eth_quantity(
                input
                    .max_fee_per_gas
                    .as_deref()
                    .unwrap_or(&fee.max_fee_per_gas),
            )?,
            max_priority_fee_per_gas: normalize_eth_quantity(
                input
                    .max_priority_fee_per_gas
                    .as_deref()
                    .unwrap_or(&fee.max_priority_fee_per_gas),
            )?,
            data: "0x".to_string(),
            from: input.from,
        })
    }

    pub fn broadcast_signed_tx(&mut self, signed_raw_tx: &str) -> Result<EvmBroadcastResult> {
        let out = self.call("eth_sendRawTransaction", serde_json::json!([signed_raw_tx]))?;
        let tx_hash = out.as_str().unwrap_or_default().to_string();
        Ok(EvmBroadcastResult {
            tx_hash,
            status: "submitted".to_string(),
        })
    }

    pub fn get_tx_status(&mut self, tx_hash: &str) -> Result<EvmTxStatusResult> {
        let receipt = self.call("eth_getTransactionReceipt", serde_json::json!([tx_hash]))?;
        if receipt.is_null() {
            return Ok(EvmTxStatusResult {
                status: "pending".to_string(),
                receipt: None,
            });
        }

        let status = receipt
            .get("status")
            .and_then(Value::as_str)
            .unwrap_or_default()
            .to_lowercase();
        if status == "0x1" || status == "1" || receipt.get("blockNumber").is_some() {
            return Ok(EvmTxStatusResult {
                status: "confirmed".to_string(),
                receipt: Some(receipt),
            });
        }
        if status == "0x0" || status == "0" {
            return Ok(EvmTxStatusResult {
                status: "failed".to_string(),
                receipt: Some(receipt),
            });
        }
        Ok(EvmTxStatusResult {
            status: "pending".to_string(),
            receipt: Some(receipt),
        })
    }
}

impl ExternalBtcRpcConnector {
    pub fn new(endpoint: impl Into<String>) -> Self {
        Self {
            endpoint: endpoint.into(),
            id_seq: 1,
            auth_header: None,
        }
    }

    pub fn new_with_basic_auth(
        endpoint: impl Into<String>,
        username: &str,
        password: &str,
    ) -> Self {
        let mut out = Self::new(endpoint);
        let token = BASE64_STANDARD.encode(format!("{}:{}", username, password));
        out.auth_header = Some(format!("Basic {}", token));
        out
    }

    pub fn set_authorization_header(&mut self, authorization_header: Option<String>) {
        self.auth_header = authorization_header;
    }

    fn call(&mut self, method: &str, params: Value) -> Result<Value> {
        let req = JsonRpcRequest {
            jsonrpc: "1.0",
            id: self.id_seq,
            method,
            params,
        };
        self.id_seq = self.id_seq.saturating_add(1);

        let mut http_req = ureq::post(&self.endpoint).set("content-type", "application/json");
        if let Some(auth) = self.auth_header.as_deref() {
            http_req = http_req.set("authorization", auth);
        }

        let response = match http_req
            .send_json(serde_json::to_value(&req).context("serialize btc json-rpc request failed")?)
        {
            Ok(resp) => resp,
            Err(ureq::Error::Status(status, resp)) => {
                let body = resp.into_string().unwrap_or_default();
                bail!("btc http request failed: status={} body={}", status, body);
            }
            Err(err) => {
                bail!("btc http request transport error: {}", err);
            }
        };

        let body: JsonRpcResponse = response
            .into_json()
            .context("decode btc json-rpc response failed")?;
        if let Some(err) = body.error {
            bail!("btc rpc error {}: {}", err.code, err.message);
        }
        Ok(body.result.unwrap_or(Value::Null))
    }

    pub fn get_chain(&mut self) -> Result<String> {
        let out = self.call("getblockchaininfo", serde_json::json!([]))?;
        Ok(out
            .get("chain")
            .and_then(Value::as_str)
            .unwrap_or("unknown")
            .to_string())
    }

    pub fn get_block_count(&mut self) -> Result<u64> {
        let out = self.call("getblockcount", serde_json::json!([]))?;
        if let Some(x) = out.as_u64() {
            return Ok(x);
        }
        if let Some(x) = out.as_i64() {
            return Ok(u64::try_from(x).unwrap_or(0));
        }
        bail!("btc getblockcount invalid response: {}", out);
    }

    pub fn get_address_balance_sats(&mut self, address: &str) -> Result<String> {
        if address.contains('(') || address.contains(')') {
            bail!("invalid btc address descriptor format");
        }
        let out = self.call(
            "scantxoutset",
            serde_json::json!(["start", [{ "desc": format!("addr({})", address) }]]),
        )?;
        let amount = out
            .get("total_amount")
            .and_then(Value::as_f64)
            .unwrap_or(0.0);
        btc_amount_to_sats_string(amount)
    }

    pub fn get_fee_suggestion(&mut self, target_blocks: Option<u32>) -> Result<BtcFeeSuggestion> {
        let target = target_blocks.unwrap_or(2).max(1);
        let out = self.call("estimatesmartfee", serde_json::json!([target]))?;
        let fee_rate_btc_per_kvb = out
            .get("feerate")
            .and_then(Value::as_f64)
            .unwrap_or(0.00001_f64);
        let fee_rate_sat_per_vb = ((fee_rate_btc_per_kvb * 100_000_000_f64) / 1000_f64)
            .ceil()
            .max(1.0);

        Ok(BtcFeeSuggestion {
            target_blocks: target,
            fee_rate_btc_per_kvb: format!("{:.8}", fee_rate_btc_per_kvb),
            fee_rate_sat_per_vb: format!("{:.0}", fee_rate_sat_per_vb),
        })
    }

    pub fn build_unsigned_transfer(
        &mut self,
        input: BtcUnsignedTransferInput,
    ) -> Result<BtcUnsignedTransfer> {
        let amount_sats_u64: u64 = input
            .amount_sats
            .trim()
            .parse()
            .context("invalid amount_sats")?;
        let amount_btc = (amount_sats_u64 as f64) / 100_000_000_f64;

        let mut outputs_obj = serde_json::Map::new();
        outputs_obj.insert(input.to_address.clone(), serde_json::json!(amount_btc));
        let outputs = Value::Object(outputs_obj);

        let mut options_obj = serde_json::Map::new();
        options_obj.insert("includeWatching".to_string(), Value::Bool(true));
        options_obj.insert(
            "replaceable".to_string(),
            Value::Bool(input.replaceable.unwrap_or(true)),
        );
        if let Some(change) = input.change_address.as_deref() {
            options_obj.insert(
                "changeAddress".to_string(),
                Value::String(change.to_string()),
            );
        }
        if let Some(lock_unspents) = input.lock_unspents {
            options_obj.insert("lockUnspents".to_string(), Value::Bool(lock_unspents));
        }
        if let Some(fee_rate_sat_per_vb) = input.fee_rate_sat_per_vb.as_deref() {
            let sat_per_vb: f64 = fee_rate_sat_per_vb
                .parse()
                .context("invalid fee_rate_sat_per_vb")?;
            let fee_rate_btc_per_kvb = sat_per_vb_to_btc_per_kvb(sat_per_vb);
            options_obj.insert(
                "fee_rate".to_string(),
                serde_json::json!(fee_rate_btc_per_kvb),
            );
        }

        let out = self.call(
            "walletcreatefundedpsbt",
            serde_json::json!([
                [],
                outputs,
                input.locktime.unwrap_or(0),
                Value::Object(options_obj),
                true
            ]),
        )?;

        let psbt = out
            .get("psbt")
            .and_then(Value::as_str)
            .context("walletcreatefundedpsbt missing psbt")?
            .to_string();

        let fee_sats = out
            .get("fee")
            .and_then(Value::as_f64)
            .map(btc_amount_to_sats_string)
            .transpose()?;

        let warnings = out
            .get("warnings")
            .and_then(Value::as_array)
            .map(|arr| {
                arr.iter()
                    .filter_map(|x| x.as_str().map(|s| s.to_string()))
                    .collect::<Vec<String>>()
            })
            .filter(|x| !x.is_empty());

        Ok(BtcUnsignedTransfer {
            psbt,
            fee_sats,
            change_position: out.get("changepos").and_then(Value::as_i64),
            warnings,
        })
    }

    pub fn broadcast_signed_tx(&mut self, signed_raw_tx_hex: &str) -> Result<BtcBroadcastResult> {
        let out = self.call("sendrawtransaction", serde_json::json!([signed_raw_tx_hex]))?;
        Ok(BtcBroadcastResult {
            txid: out.as_str().unwrap_or_default().to_string(),
            status: "submitted".to_string(),
        })
    }

    pub fn get_tx_status(&mut self, txid: &str) -> Result<BtcTxStatusResult> {
        match self.call("getrawtransaction", serde_json::json!([txid, true])) {
            Ok(tx) => {
                let confirmations = tx.get("confirmations").and_then(Value::as_i64).unwrap_or(0);
                if confirmations > 0 {
                    return Ok(BtcTxStatusResult {
                        status: "confirmed".to_string(),
                        tx: Some(tx),
                        mempool: None,
                    });
                }
                if confirmations < 0 {
                    return Ok(BtcTxStatusResult {
                        status: "failed".to_string(),
                        tx: Some(tx),
                        mempool: None,
                    });
                }
                return Ok(BtcTxStatusResult {
                    status: "pending".to_string(),
                    tx: Some(tx),
                    mempool: None,
                });
            }
            Err(err) => {
                if !is_btc_rpc_not_found_error(&err) {
                    return Err(err);
                }
            }
        }

        match self.call("getmempoolentry", serde_json::json!([txid])) {
            Ok(mempool) => Ok(BtcTxStatusResult {
                status: "pending".to_string(),
                tx: None,
                mempool: Some(mempool),
            }),
            Err(err) => {
                if is_btc_rpc_not_found_error(&err) {
                    Ok(BtcTxStatusResult {
                        status: "submitted".to_string(),
                        tx: None,
                        mempool: None,
                    })
                } else {
                    Err(err)
                }
            }
        }
    }
}

impl ExternalSolanaRpcConnector {
    pub fn new(endpoint: impl Into<String>) -> Self {
        Self {
            endpoint: endpoint.into(),
            id_seq: 1,
            commitment: "confirmed".to_string(),
        }
    }

    pub fn set_commitment(&mut self, commitment: &str) {
        self.commitment = commitment.to_string();
    }

    fn call(&mut self, method: &str, params: Value) -> Result<Value> {
        let req = JsonRpcRequest {
            jsonrpc: "2.0",
            id: self.id_seq,
            method,
            params,
        };
        self.id_seq = self.id_seq.saturating_add(1);

        let response = match ureq::post(&self.endpoint)
            .set("content-type", "application/json")
            .send_json(
                serde_json::to_value(&req).context("serialize solana json-rpc request failed")?,
            ) {
            Ok(resp) => resp,
            Err(ureq::Error::Status(status, resp)) => {
                let body = resp.into_string().unwrap_or_default();
                bail!(
                    "solana http request failed: status={} body={}",
                    status,
                    body
                );
            }
            Err(err) => {
                bail!("solana http request transport error: {}", err);
            }
        };

        let body: JsonRpcResponse = response
            .into_json()
            .context("decode solana json-rpc response failed")?;
        if let Some(err) = body.error {
            bail!("solana rpc error {}: {}", err.code, err.message);
        }
        Ok(body.result.unwrap_or(Value::Null))
    }

    pub fn get_version(&mut self) -> Result<Value> {
        self.call("getVersion", serde_json::json!([]))
    }

    pub fn get_slot(&mut self) -> Result<u64> {
        let out = self.call(
            "getSlot",
            serde_json::json!([{ "commitment": self.commitment.clone() }]),
        )?;
        if let Some(x) = out.as_u64() {
            return Ok(x);
        }
        if let Some(x) = out.as_i64() {
            return Ok(u64::try_from(x).unwrap_or(0));
        }
        bail!("solana getSlot invalid response: {}", out);
    }

    pub fn get_balance(&mut self, pubkey: &str) -> Result<String> {
        let out = self.call(
            "getBalance",
            serde_json::json!([pubkey, { "commitment": self.commitment.clone() }]),
        )?;
        let lamports = out.get("value").and_then(Value::as_u64).unwrap_or(0);
        Ok(lamports.to_string())
    }

    pub fn get_latest_blockhash(&mut self) -> Result<(String, Option<u64>)> {
        let out = self.call(
            "getLatestBlockhash",
            serde_json::json!([{ "commitment": self.commitment.clone() }]),
        )?;
        let value = out.get("value").cloned().unwrap_or(Value::Null);
        let blockhash = value
            .get("blockhash")
            .and_then(Value::as_str)
            .context("missing blockhash in getLatestBlockhash response")?
            .to_string();
        let last_valid_block_height = value.get("lastValidBlockHeight").and_then(Value::as_u64);
        Ok((blockhash, last_valid_block_height))
    }

    pub fn get_fee_suggestion(&mut self) -> Result<SolanaFeeSuggestion> {
        let (recent_blockhash, last_valid_block_height) = self.get_latest_blockhash()?;
        let mut lamports_per_signature = 5000_u64;
        if let Ok(fees) = self.call(
            "getFees",
            serde_json::json!([{ "commitment": self.commitment.clone() }]),
        ) {
            if let Some(x) = fees
                .get("value")
                .and_then(|x| x.get("feeCalculator"))
                .and_then(|x| x.get("lamportsPerSignature"))
                .and_then(Value::as_u64)
            {
                lamports_per_signature = x;
            }
        }

        let prioritization_fee_lamports = self
            .call("getRecentPrioritizationFees", serde_json::json!([]))
            .ok()
            .and_then(|x| x.as_array().cloned())
            .and_then(|arr| {
                arr.iter()
                    .filter_map(|entry| entry.get("prioritizationFee").and_then(Value::as_u64))
                    .max()
            })
            .filter(|x| *x > 0)
            .map(|x| x.to_string());

        Ok(SolanaFeeSuggestion {
            lamports_per_signature: lamports_per_signature.to_string(),
            recent_blockhash: Some(recent_blockhash),
            last_valid_block_height,
            prioritization_fee_lamports,
        })
    }

    pub fn build_unsigned_transfer(
        &mut self,
        input: SolanaUnsignedTransferInput,
    ) -> Result<SolanaUnsignedTransfer> {
        let recent_blockhash = if let Some(x) = input.recent_blockhash {
            x
        } else {
            let (x, _) = self.get_latest_blockhash()?;
            x
        };
        let lamports = normalize_solana_lamports(&input.lamports)?;
        let fee_payer = input.fee_payer.unwrap_or_else(|| input.from_pubkey.clone());

        let instruction = serde_json::json!({
            "programId": "11111111111111111111111111111111",
            "accounts": [
                {
                    "pubkey": input.from_pubkey,
                    "isSigner": true,
                    "isWritable": true
                },
                {
                    "pubkey": input.to_pubkey,
                    "isSigner": false,
                    "isWritable": true
                }
            ],
            "dataLayout": {
                "instruction": "transfer",
                "lamports": lamports
            }
        });

        Ok(SolanaUnsignedTransfer {
            fee_payer,
            recent_blockhash,
            instructions: vec![instruction],
        })
    }

    pub fn broadcast_signed_tx(&mut self, signed_tx_base64: &str) -> Result<SolanaBroadcastResult> {
        let out = self.call(
            "sendTransaction",
            serde_json::json!([
                signed_tx_base64,
                {
                    "encoding": "base64",
                    "preflightCommitment": self.commitment.clone(),
                    "skipPreflight": false,
                    "maxRetries": 3
                }
            ]),
        )?;
        Ok(SolanaBroadcastResult {
            signature: out.as_str().unwrap_or_default().to_string(),
            status: "submitted".to_string(),
        })
    }

    pub fn get_tx_status(&mut self, signature: &str) -> Result<SolanaTxStatusResult> {
        let out = self.call(
            "getSignatureStatuses",
            serde_json::json!([[signature], { "searchTransactionHistory": true }]),
        )?;
        let signature_status = out
            .get("value")
            .and_then(Value::as_array)
            .and_then(|arr| arr.first().cloned());

        let Some(status_obj) = signature_status.clone() else {
            return Ok(SolanaTxStatusResult {
                status: "submitted".to_string(),
                signature_status: None,
                transaction: None,
            });
        };

        if !status_obj.get("err").unwrap_or(&Value::Null).is_null() {
            return Ok(SolanaTxStatusResult {
                status: "failed".to_string(),
                signature_status: Some(status_obj),
                transaction: None,
            });
        }

        let confirmation_status = status_obj
            .get("confirmationStatus")
            .and_then(Value::as_str)
            .unwrap_or_default()
            .to_lowercase();

        if confirmation_status == "confirmed" || confirmation_status == "finalized" {
            let transaction = self
                .call(
                    "getTransaction",
                    serde_json::json!([
                        signature,
                        {
                            "commitment": self.commitment.clone(),
                            "encoding": "jsonParsed",
                            "maxSupportedTransactionVersion": 0
                        }
                    ]),
                )
                .ok();
            return Ok(SolanaTxStatusResult {
                status: "confirmed".to_string(),
                signature_status: Some(status_obj),
                transaction,
            });
        }

        Ok(SolanaTxStatusResult {
            status: "pending".to_string(),
            signature_status: Some(status_obj),
            transaction: None,
        })
    }
}

impl ExternalAssetRouter {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn with_evm(mut self, connector: ExternalEvmRpcConnector) -> Self {
        self.evm = Some(connector);
        self
    }

    pub fn with_btc(mut self, connector: ExternalBtcRpcConnector) -> Self {
        self.btc = Some(connector);
        self
    }

    pub fn with_solana(mut self, connector: ExternalSolanaRpcConnector) -> Self {
        self.solana = Some(connector);
        self
    }

    pub fn set_evm(&mut self, connector: ExternalEvmRpcConnector) {
        self.evm = Some(connector);
    }

    pub fn set_btc(&mut self, connector: ExternalBtcRpcConnector) {
        self.btc = Some(connector);
    }

    pub fn set_solana(&mut self, connector: ExternalSolanaRpcConnector) {
        self.solana = Some(connector);
    }

    pub fn get_balance(&mut self, input: ExternalBalanceInput) -> Result<ExternalBalanceResult> {
        match input.connector {
            ExternalConnectorKind::Evm => {
                let evm = self
                    .evm
                    .as_mut()
                    .context("external connector 'evm' is not configured")?;
                let amount = evm.get_balance(&input.owner, Some("latest"))?;
                Ok(ExternalBalanceResult {
                    amount: amount.clone(),
                    raw: Some(serde_json::json!({ "balanceHex": amount })),
                })
            }
            ExternalConnectorKind::Btc => {
                let btc = self
                    .btc
                    .as_mut()
                    .context("external connector 'btc' is not configured")?;
                let amount = btc.get_address_balance_sats(&input.owner)?;
                Ok(ExternalBalanceResult {
                    amount: amount.clone(),
                    raw: Some(serde_json::json!({ "balanceSats": amount })),
                })
            }
            ExternalConnectorKind::Solana => {
                let solana = self
                    .solana
                    .as_mut()
                    .context("external connector 'solana' is not configured")?;
                let amount = solana.get_balance(&input.owner)?;
                Ok(ExternalBalanceResult {
                    amount: amount.clone(),
                    raw: Some(serde_json::json!({ "balanceLamports": amount })),
                })
            }
        }
    }

    pub fn build_unsigned_transfer(
        &mut self,
        input: ExternalUnsignedTransferInput,
    ) -> Result<ExternalUnsignedTransferResult> {
        let sign_intent_id = new_external_sign_intent_id(&input.connector);
        match input.connector {
            ExternalConnectorKind::Evm => {
                let evm = self
                    .evm
                    .as_mut()
                    .context("external connector 'evm' is not configured")?;
                let raw = evm.build_unsigned_transfer(EvmUnsignedTransferInput {
                    from: Some(input.from),
                    to: input.to,
                    amount_wei: input.amount,
                    nonce: None,
                    chain_id: None,
                    gas_limit: None,
                    max_fee_per_gas: None,
                    max_priority_fee_per_gas: None,
                })?;
                Ok(ExternalUnsignedTransferResult {
                    connector: ExternalConnectorKind::Evm,
                    chain: input.chain,
                    payload_format: "evm_unsigned_tx_json_v1".to_string(),
                    unsigned_payload: serde_json::to_string(&raw)
                        .context("serialize evm unsigned transfer failed")?,
                    sign_intent_id,
                    raw: serde_json::to_value(&raw).ok(),
                })
            }
            ExternalConnectorKind::Btc => {
                let btc = self
                    .btc
                    .as_mut()
                    .context("external connector 'btc' is not configured")?;
                let raw = btc.build_unsigned_transfer(BtcUnsignedTransferInput {
                    to_address: input.to,
                    amount_sats: input.amount,
                    change_address: Some(input.from),
                    fee_rate_sat_per_vb: None,
                    locktime: None,
                    lock_unspents: None,
                    replaceable: None,
                })?;
                Ok(ExternalUnsignedTransferResult {
                    connector: ExternalConnectorKind::Btc,
                    chain: input.chain,
                    payload_format: "btc_psbt_v1".to_string(),
                    unsigned_payload: raw.psbt.clone(),
                    sign_intent_id,
                    raw: serde_json::to_value(&raw).ok(),
                })
            }
            ExternalConnectorKind::Solana => {
                let solana = self
                    .solana
                    .as_mut()
                    .context("external connector 'solana' is not configured")?;
                let raw = solana.build_unsigned_transfer(SolanaUnsignedTransferInput {
                    from_pubkey: input.from,
                    to_pubkey: input.to,
                    lamports: input.amount,
                    recent_blockhash: None,
                    fee_payer: None,
                })?;
                Ok(ExternalUnsignedTransferResult {
                    connector: ExternalConnectorKind::Solana,
                    chain: input.chain,
                    payload_format: "solana_unsigned_tx_json_v1".to_string(),
                    unsigned_payload: serde_json::to_string(&raw)
                        .context("serialize solana unsigned transfer failed")?,
                    sign_intent_id,
                    raw: serde_json::to_value(&raw).ok(),
                })
            }
        }
    }

    pub fn broadcast_signed_tx(
        &mut self,
        input: ExternalBroadcastInput,
    ) -> Result<ExternalBroadcastStatus> {
        match input.connector {
            ExternalConnectorKind::Evm => {
                let evm = self
                    .evm
                    .as_mut()
                    .context("external connector 'evm' is not configured")?;
                let raw = evm.broadcast_signed_tx(&input.signed_payload)?;
                Ok(ExternalBroadcastStatus {
                    connector: ExternalConnectorKind::Evm,
                    chain: input.chain,
                    tx_hash: raw.tx_hash.clone(),
                    status: raw.status.clone(),
                    raw: serde_json::to_value(&raw).ok(),
                })
            }
            ExternalConnectorKind::Btc => {
                let btc = self
                    .btc
                    .as_mut()
                    .context("external connector 'btc' is not configured")?;
                let raw = btc.broadcast_signed_tx(&input.signed_payload)?;
                Ok(ExternalBroadcastStatus {
                    connector: ExternalConnectorKind::Btc,
                    chain: input.chain,
                    tx_hash: raw.txid.clone(),
                    status: raw.status.clone(),
                    raw: serde_json::to_value(&raw).ok(),
                })
            }
            ExternalConnectorKind::Solana => {
                let solana = self
                    .solana
                    .as_mut()
                    .context("external connector 'solana' is not configured")?;
                let raw = solana.broadcast_signed_tx(&input.signed_payload)?;
                Ok(ExternalBroadcastStatus {
                    connector: ExternalConnectorKind::Solana,
                    chain: input.chain,
                    tx_hash: raw.signature.clone(),
                    status: raw.status.clone(),
                    raw: serde_json::to_value(&raw).ok(),
                })
            }
        }
    }

    pub fn get_tx_status(
        &mut self,
        input: ExternalTxStatusInput,
    ) -> Result<ExternalTxStatusSummary> {
        match input.connector {
            ExternalConnectorKind::Evm => {
                let evm = self
                    .evm
                    .as_mut()
                    .context("external connector 'evm' is not configured")?;
                let raw = evm.get_tx_status(&input.tx_hash)?;
                Ok(ExternalTxStatusSummary {
                    connector: ExternalConnectorKind::Evm,
                    chain: input.chain,
                    tx_hash: input.tx_hash,
                    status: raw.status.clone(),
                    receipt: raw.receipt.clone(),
                    raw: serde_json::to_value(&raw).ok(),
                })
            }
            ExternalConnectorKind::Btc => {
                let btc = self
                    .btc
                    .as_mut()
                    .context("external connector 'btc' is not configured")?;
                let raw = btc.get_tx_status(&input.tx_hash)?;
                Ok(ExternalTxStatusSummary {
                    connector: ExternalConnectorKind::Btc,
                    chain: input.chain,
                    tx_hash: input.tx_hash,
                    status: raw.status.clone(),
                    receipt: raw.tx.clone().or(raw.mempool.clone()),
                    raw: serde_json::to_value(&raw).ok(),
                })
            }
            ExternalConnectorKind::Solana => {
                let solana = self
                    .solana
                    .as_mut()
                    .context("external connector 'solana' is not configured")?;
                let raw = solana.get_tx_status(&input.tx_hash)?;
                Ok(ExternalTxStatusSummary {
                    connector: ExternalConnectorKind::Solana,
                    chain: input.chain,
                    tx_hash: input.tx_hash,
                    status: raw.status.clone(),
                    receipt: raw.transaction.clone().or(raw.signature_status.clone()),
                    raw: serde_json::to_value(&raw).ok(),
                })
            }
        }
    }

    pub fn wallet_ext_get_balance(
        &mut self,
        connector: &str,
        chain: &str,
        asset_id: &str,
        owner: &str,
    ) -> Result<ExternalBalanceResult> {
        self.get_balance(ExternalBalanceInput {
            connector: parse_external_connector_kind(connector)?,
            chain: chain.to_string(),
            asset_id: asset_id.to_string(),
            owner: owner.to_string(),
        })
    }

    pub fn wallet_ext_build_unsigned_transfer(
        &mut self,
        connector: &str,
        chain: &str,
        asset_id: &str,
        from: &str,
        to: &str,
        amount: &str,
    ) -> Result<ExternalUnsignedTransferResult> {
        self.build_unsigned_transfer(ExternalUnsignedTransferInput {
            connector: parse_external_connector_kind(connector)?,
            chain: chain.to_string(),
            asset_id: asset_id.to_string(),
            from: from.to_string(),
            to: to.to_string(),
            amount: amount.to_string(),
        })
    }

    pub fn wallet_ext_broadcast_signed_tx(
        &mut self,
        connector: &str,
        chain: &str,
        signed_payload: &str,
    ) -> Result<ExternalBroadcastStatus> {
        self.broadcast_signed_tx(ExternalBroadcastInput {
            connector: parse_external_connector_kind(connector)?,
            chain: chain.to_string(),
            signed_payload: signed_payload.to_string(),
        })
    }

    pub fn wallet_ext_get_tx_status(
        &mut self,
        connector: &str,
        chain: &str,
        tx_hash: &str,
    ) -> Result<ExternalTxStatusSummary> {
        self.get_tx_status(ExternalTxStatusInput {
            connector: parse_external_connector_kind(connector)?,
            chain: chain.to_string(),
            tx_hash: tx_hash.to_string(),
        })
    }
}

fn sat_per_vb_to_btc_per_kvb(fee_rate_sat_per_vb: f64) -> f64 {
    (fee_rate_sat_per_vb * 1000_f64) / 100_000_000_f64
}

fn btc_amount_to_sats_string(amount_btc: f64) -> Result<String> {
    if !amount_btc.is_finite() || amount_btc < 0_f64 {
        bail!("invalid btc amount value: {}", amount_btc);
    }
    let sats = (amount_btc * 100_000_000_f64).round();
    Ok(format!("{:.0}", sats))
}

fn is_btc_rpc_not_found_error(err: &anyhow::Error) -> bool {
    let msg = err.to_string();
    msg.contains("btc rpc error -5")
        || msg.contains("btc rpc error -8")
        || msg.contains("btc rpc error -32601")
}

fn normalize_solana_lamports(value: &str) -> Result<String> {
    let v = value.trim();
    if v.is_empty() {
        return Ok("0".to_string());
    }
    let x: u128 = v.parse().context("invalid solana lamports quantity")?;
    Ok(x.to_string())
}

fn new_external_sign_intent_id(connector: &ExternalConnectorKind) -> String {
    let now_ms = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_else(|_| Duration::from_millis(0))
        .as_millis();
    let suffix = match connector {
        ExternalConnectorKind::Evm => "evm",
        ExternalConnectorKind::Btc => "btc",
        ExternalConnectorKind::Solana => "solana",
    };
    format!("ext_{}_{}", suffix, now_ms)
}

fn parse_external_connector_kind(connector: &str) -> Result<ExternalConnectorKind> {
    let normalized = connector.trim().to_lowercase();
    match normalized.as_str() {
        "evm" => Ok(ExternalConnectorKind::Evm),
        "btc" => Ok(ExternalConnectorKind::Btc),
        "solana" => Ok(ExternalConnectorKind::Solana),
        _ => bail!(
            "unsupported external connector '{}', expected one of: evm|btc|solana",
            connector
        ),
    }
}

fn normalize_eth_quantity(value: &str) -> Result<String> {
    let v = value.trim().to_lowercase();
    if v.is_empty() {
        return Ok("0x0".to_string());
    }
    if let Some(body) = v.strip_prefix("0x") {
        let clean = body.trim_start_matches('0');
        return Ok(format!("0x{}", if clean.is_empty() { "0" } else { clean }));
    }
    let n: u128 = v.parse().context("invalid decimal quantity")?;
    Ok(to_eth_quantity(n))
}

fn parse_eth_quantity_u128(value: &str) -> Result<u128> {
    let v = normalize_eth_quantity(value)?;
    let body = v.trim_start_matches("0x");
    u128::from_str_radix(body, 16).context("invalid hex quantity")
}

fn to_eth_quantity(value: u128) -> String {
    format!("0x{:x}", value)
}

impl WalletSdkClient {
    pub fn new(endpoint: impl Into<String>) -> Self {
        Self {
            endpoint: endpoint.into(),
            id_seq: 1,
            retry_policy: RetryPolicy::default(),
            circuit_breaker_policy: CircuitBreakerPolicy::default(),
            consecutive_failures: 0,
            circuit_open_until_ms: 0,
            local_security: None,
        }
    }

    pub fn new_with_resilience(
        endpoint: impl Into<String>,
        retry_policy: RetryPolicy,
        circuit_breaker_policy: CircuitBreakerPolicy,
    ) -> Self {
        let mut out = Self::new(endpoint);
        out.set_retry_policy(retry_policy);
        out.set_circuit_breaker_policy(circuit_breaker_policy);
        out
    }

    pub fn set_retry_policy(&mut self, retry_policy: RetryPolicy) {
        self.retry_policy = RetryPolicy {
            max_attempts: retry_policy.max_attempts.max(1),
            base_delay_ms: retry_policy.base_delay_ms.max(50),
            max_delay_ms: retry_policy.max_delay_ms.max(100),
            retryable_status_codes: if retry_policy.retryable_status_codes.is_empty() {
                RetryPolicy::default().retryable_status_codes
            } else {
                retry_policy.retryable_status_codes
            },
        };
    }

    pub fn set_circuit_breaker_policy(&mut self, circuit_breaker_policy: CircuitBreakerPolicy) {
        self.circuit_breaker_policy = CircuitBreakerPolicy {
            failure_threshold: circuit_breaker_policy.failure_threshold.max(1),
            open_ms: circuit_breaker_policy.open_ms.max(1000),
        };
    }

    pub fn set_local_security_manager(&mut self, mgr: Option<LocalSecurityManager>) {
        self.local_security = mgr;
    }

    pub fn local_security_export_json(&self) -> Result<Option<String>> {
        self.local_security
            .as_ref()
            .map(|x| x.export_json())
            .transpose()
    }

    pub fn local_security_import_json(&mut self, snapshot: &str) -> Result<()> {
        let mgr = LocalSecurityManager::import_json(snapshot)?;
        self.local_security = Some(mgr);
        Ok(())
    }

    fn now_ms() -> u128 {
        SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap_or_else(|_| Duration::from_millis(0))
            .as_millis()
    }

    fn check_circuit_before_call(&self) -> Result<()> {
        if self.circuit_open_until_ms > Self::now_ms() {
            bail!(
                "wallet sdk circuit open until {}",
                self.circuit_open_until_ms
            );
        }
        Ok(())
    }

    fn record_request_success(&mut self) {
        self.consecutive_failures = 0;
    }

    fn record_request_failure(&mut self) {
        self.consecutive_failures = self.consecutive_failures.saturating_add(1);
        if self.consecutive_failures >= self.circuit_breaker_policy.failure_threshold {
            self.circuit_open_until_ms =
                Self::now_ms().saturating_add(u128::from(self.circuit_breaker_policy.open_ms));
            self.consecutive_failures = 0;
        }
    }

    fn is_retryable_http_status(&self, status: u16) -> bool {
        self.retry_policy.retryable_status_codes.contains(&status)
    }

    fn retry_backoff_ms(&self, attempt: u32) -> u64 {
        let power = attempt.saturating_sub(1).min(16);
        let factor = 2_u64.saturating_pow(power);
        self.retry_policy
            .base_delay_ms
            .saturating_mul(factor)
            .min(self.retry_policy.max_delay_ms)
    }

    fn emit_progress<F>(&self, on_progress: &mut F, event: ProgressEvent)
    where
        F: FnMut(&ProgressEvent),
    {
        on_progress(&event);
    }

    fn emit_status<F>(&self, on_status: &mut F, event: TxStatusEvent)
    where
        F: FnMut(&TxStatusEvent),
    {
        on_status(&event);
    }

    fn build_tx_status_summary(
        status: Option<&str>,
        receipt: Option<Value>,
        fallback_raw_status: Option<&str>,
    ) -> TxStatusSummary {
        let raw_status = status
            .map(|s| s.to_string())
            .or_else(|| fallback_raw_status.map(|s| s.to_string()))
            .unwrap_or_else(|| "unknown".to_string());
        let canonical_status =
            map_raw_tx_status_to_canonical(Some(raw_status.as_str()), receipt.as_ref());
        let status_label = canonical_tx_status_label(canonical_status.clone()).to_string();
        TxStatusSummary {
            raw_status,
            canonical_status,
            status_label,
            receipt,
        }
    }

    fn pick_string(value: &Value, keys: &[&str]) -> Option<String> {
        keys.iter().find_map(|key| {
            value
                .get(*key)
                .and_then(Value::as_str)
                .map(|x| x.to_string())
        })
    }

    fn now_ms_u64() -> u64 {
        u64::try_from(Self::now_ms()).unwrap_or(u64::MAX)
    }

    fn sha256_hex(input: &str) -> String {
        let mut hasher = Sha256::new();
        hasher.update(input.as_bytes());
        let out = hasher.finalize();
        let mut hex = String::with_capacity(66);
        hex.push_str("0x");
        for b in out {
            hex.push_str(&format!("{:02x}", b));
        }
        hex
    }

    fn build_key_lite_sign_intent(
        request: &TransferSignRequest,
        now_ms: u64,
        intent_ttl_ms: u64,
    ) -> KeyLiteSignIntentV1 {
        let payload_hash = Self::sha256_hex(&request.unsigned_payload);
        let challenge = Self::sha256_hex(&format!(
            "{}|{}|{}|{}",
            request.sign_intent_id.clone().unwrap_or_default(),
            request.chain,
            request.unsigned_payload,
            now_ms
        ));
        let policy_hash = Self::sha256_hex(&format!(
            "{}|{}|{}|{}",
            request.domain, request.chain, request.transfer.standard, request.transfer.asset_id
        ));
        let intent_id = request.sign_intent_id.clone().unwrap_or_else(|| {
            let suffix: String = challenge.chars().skip(2).take(16).collect();
            format!("lite_{}", suffix)
        });
        let expires_at_ms = now_ms.saturating_add(intent_ttl_ms.max(1));
        KeyLiteSignIntentV1 {
            version: "1".to_string(),
            intent_id,
            domain: request.domain.clone(),
            chain: request.chain.clone(),
            uca_id: None,
            from: Some(request.transfer.from.clone()),
            to: request.transfer.to.clone(),
            amount: request.transfer.amount.clone(),
            asset: KeyLiteAssetRef {
                domain: request.transfer.domain.clone(),
                chain: request.transfer.chain.clone(),
                standard: request.transfer.standard.clone(),
                asset_id: request.transfer.asset_id.clone(),
            },
            nonce: "0x0".to_string(),
            payload_hash,
            policy_hash,
            challenge,
            expires_at_ms,
        }
    }

    fn compose_key_lite_signed_payload(
        request: &TransferSignRequest,
        intent: &KeyLiteSignIntentV1,
        sign_result: &novovm_key_sdk_lite_rust::SignResultV1,
    ) -> Result<String> {
        let out = serde_json::json!({
            "version": "1",
            "envelope": "novovm_wallet_signed_payload_v1",
            "unsignedPayload": request.unsigned_payload,
            "signature": sign_result.signature,
            "algorithm": sign_result.algorithm,
            "intentId": intent.intent_id,
            "payloadHash": intent.payload_hash,
            "signer": {
                "deviceId": sign_result.device_id,
                "pubkeyHint": sign_result.pubkey_hint,
                "attestation": sign_result.attestation
            }
        });
        serde_json::to_string(&out).context("serialize key-lite signed payload failed")
    }

    pub fn sign_transfer_request_with_key_lite<S>(
        key_lite_signer: &S,
        request: &TransferSignRequest,
        intent_ttl_ms: u64,
    ) -> Result<TransferSignResult>
    where
        S: KeyLiteSigner,
    {
        let now_ms = Self::now_ms_u64();
        let intent = Self::build_key_lite_sign_intent(request, now_ms, intent_ttl_ms);
        key_lite_signer.verify_intent(&intent, now_ms)?;
        let sign_result = key_lite_signer.sign_intent(&intent)?;
        if sign_result.intent_id != intent.intent_id {
            bail!("SIGN_FAILED_INTENT_ID_MISMATCH");
        }
        if sign_result.signature.trim().is_empty() {
            bail!("SIGN_FAILED_EMPTY_SIGNATURE");
        }
        let signed_payload = Self::compose_key_lite_signed_payload(request, &intent, &sign_result)?;
        Ok(TransferSignResult {
            signed_payload,
            signer_mode: Some("key_lite".to_string()),
            signature: Some(sign_result.signature.clone()),
            sign_meta: Some(serde_json::json!({
                "intentId": intent.intent_id,
                "algorithm": sign_result.algorithm,
                "signedAtMs": sign_result.signed_at_ms,
                "deviceId": sign_result.device_id
            })),
        })
    }

    fn to_transfer_sign_result_with_mode(
        mode: &str,
        request: &TransferSignRequest,
        intent: &KeyLiteSignIntentV1,
        sign_result: &KeyLiteSignResultV1,
    ) -> Result<TransferSignResult> {
        if sign_result.intent_id != intent.intent_id {
            bail!("SIGN_FAILED_INTENT_ID_MISMATCH");
        }
        if sign_result.signature.trim().is_empty() {
            bail!("SIGN_FAILED_EMPTY_SIGNATURE");
        }
        let signed_payload = Self::compose_key_lite_signed_payload(request, intent, sign_result)?;
        Ok(TransferSignResult {
            signed_payload,
            signer_mode: Some(mode.to_string()),
            signature: Some(sign_result.signature.clone()),
            sign_meta: Some(serde_json::json!({
                "intentId": intent.intent_id,
                "algorithm": sign_result.algorithm,
                "signedAtMs": sign_result.signed_at_ms,
                "deviceId": sign_result.device_id
            })),
        })
    }

    pub fn sign_transfer_request_via_airgap_qr_bridge<B>(
        qr_bridge: &B,
        request: &TransferSignRequest,
        max_payload_chars: usize,
        qr_timeout_ms: u64,
        intent_ttl_ms: u64,
    ) -> Result<TransferSignResult>
    where
        B: QrFramesBridge,
    {
        let now_ms = Self::now_ms_u64();
        let intent = Self::build_key_lite_sign_intent(request, now_ms, intent_ttl_ms);
        let sign_result =
            sign_intent_via_airgap_qr_shards(qr_bridge, &intent, max_payload_chars, qr_timeout_ms)?;
        Self::to_transfer_sign_result_with_mode("airgap_qr", request, &intent, &sign_result)
    }

    pub fn sign_transfer_request_via_usb_session_bridge<B>(
        usb_bridge: &B,
        request: &TransferSignRequest,
        usb_timeout_ms: u64,
        intent_ttl_ms: u64,
    ) -> Result<TransferSignResult>
    where
        B: UsbSessionBridge,
    {
        let now_ms = Self::now_ms_u64();
        let intent = Self::build_key_lite_sign_intent(request, now_ms, intent_ttl_ms);
        let sign_result = sign_intent_via_usb_session(usb_bridge, &intent, usb_timeout_ms)?;
        Self::to_transfer_sign_result_with_mode("usb_c", request, &intent, &sign_result)
    }

    pub fn call_with_progress<F>(
        &mut self,
        method: &str,
        params: Value,
        mut on_progress: F,
    ) -> Result<Value>
    where
        F: FnMut(&ProgressEvent),
    {
        let flow_id = format!("query-{}-{}", Self::now_ms(), self.id_seq);
        self.emit_progress(
            &mut on_progress,
            ProgressEvent {
                flow_id: flow_id.clone(),
                kind: "query".to_string(),
                stage: "start".to_string(),
                percent: 0,
                method: Some(method.to_string()),
                message: None,
                timestamp_ms: Self::now_ms(),
                data: None,
            },
        );

        if let Err(err) = self.check_circuit_before_call() {
            self.emit_progress(
                &mut on_progress,
                ProgressEvent {
                    flow_id: flow_id.clone(),
                    kind: "query".to_string(),
                    stage: "failed".to_string(),
                    percent: 100,
                    method: Some(method.to_string()),
                    message: Some(err.to_string()),
                    timestamp_ms: Self::now_ms(),
                    data: None,
                },
            );
            return Err(err);
        }

        let req = JsonRpcRequest {
            jsonrpc: "2.0",
            id: self.id_seq,
            method,
            params,
        };
        self.id_seq = self.id_seq.saturating_add(1);

        self.emit_progress(
            &mut on_progress,
            ProgressEvent {
                flow_id: flow_id.clone(),
                kind: "query".to_string(),
                stage: "request_sent".to_string(),
                percent: 30,
                method: Some(method.to_string()),
                message: None,
                timestamp_ms: Self::now_ms(),
                data: None,
            },
        );

        let req_json = serde_json::to_value(&req).context("serialize request failed")?;
        let max_attempts = self.retry_policy.max_attempts.max(1);
        let mut response = None;
        let mut last_error_message = None::<String>;

        for attempt in 1..=max_attempts {
            if attempt > 1 {
                self.emit_progress(
                    &mut on_progress,
                    ProgressEvent {
                        flow_id: flow_id.clone(),
                        kind: "query".to_string(),
                        stage: "request_sent".to_string(),
                        percent: 30,
                        method: Some(method.to_string()),
                        message: Some(format!("retry attempt {}/{}", attempt, max_attempts)),
                        timestamp_ms: Self::now_ms(),
                        data: None,
                    },
                );
            }

            match ureq::post(&self.endpoint)
                .set("content-type", "application/json")
                .send_json(req_json.clone())
            {
                Ok(resp) => {
                    response = Some(resp);
                    break;
                }
                Err(ureq::Error::Status(status, resp)) => {
                    let body = resp.into_string().unwrap_or_default();
                    self.record_request_failure();
                    last_error_message = Some(format!(
                        "http request failed: status={} body={}",
                        status, body
                    ));
                    let retryable = self.is_retryable_http_status(status);
                    if retryable && attempt < max_attempts {
                        let wait_ms = self.retry_backoff_ms(attempt);
                        thread::sleep(Duration::from_millis(wait_ms));
                        continue;
                    }
                    self.emit_progress(
                        &mut on_progress,
                        ProgressEvent {
                            flow_id: flow_id.clone(),
                            kind: "query".to_string(),
                            stage: "failed".to_string(),
                            percent: 100,
                            method: Some(method.to_string()),
                            message: Some(format!("http request failed: status={}", status)),
                            timestamp_ms: Self::now_ms(),
                            data: Some(serde_json::json!({ "body": body })),
                        },
                    );
                    bail!("http request failed: status={} body={}", status, body);
                }
                Err(err) => {
                    self.record_request_failure();
                    last_error_message = Some(format!("http request transport error: {}", err));
                    if attempt < max_attempts {
                        let wait_ms = self.retry_backoff_ms(attempt);
                        thread::sleep(Duration::from_millis(wait_ms));
                        continue;
                    }
                    self.emit_progress(
                        &mut on_progress,
                        ProgressEvent {
                            flow_id: flow_id.clone(),
                            kind: "query".to_string(),
                            stage: "failed".to_string(),
                            percent: 100,
                            method: Some(method.to_string()),
                            message: Some(format!("http request transport error: {}", err)),
                            timestamp_ms: Self::now_ms(),
                            data: None,
                        },
                    );
                    bail!("http request transport error: {}", err);
                }
            }
        }

        let response = response.context(
            last_error_message.unwrap_or_else(|| "request attempts exhausted".to_string()),
        )?;

        self.emit_progress(
            &mut on_progress,
            ProgressEvent {
                flow_id: flow_id.clone(),
                kind: "query".to_string(),
                stage: "response_received".to_string(),
                percent: 80,
                method: Some(method.to_string()),
                message: None,
                timestamp_ms: Self::now_ms(),
                data: None,
            },
        );

        let body: JsonRpcResponse = match response.into_json() {
            Ok(x) => x,
            Err(err) => {
                self.record_request_failure();
                self.emit_progress(
                    &mut on_progress,
                    ProgressEvent {
                        flow_id: flow_id.clone(),
                        kind: "query".to_string(),
                        stage: "failed".to_string(),
                        percent: 100,
                        method: Some(method.to_string()),
                        message: Some(format!("decode json-rpc response failed: {}", err)),
                        timestamp_ms: Self::now_ms(),
                        data: None,
                    },
                );
                bail!("decode json-rpc response failed: {}", err);
            }
        };
        if let Some(err) = body.error {
            self.record_request_failure();
            self.emit_progress(
                &mut on_progress,
                ProgressEvent {
                    flow_id: flow_id.clone(),
                    kind: "query".to_string(),
                    stage: "failed".to_string(),
                    percent: 100,
                    method: Some(method.to_string()),
                    message: Some(format!("rpc error {}: {}", err.code, err.message)),
                    timestamp_ms: Self::now_ms(),
                    data: None,
                },
            );
            bail!("rpc error {}: {}", err.code, err.message);
        }
        self.record_request_success();

        self.emit_progress(
            &mut on_progress,
            ProgressEvent {
                flow_id,
                kind: "query".to_string(),
                stage: "done".to_string(),
                percent: 100,
                method: Some(method.to_string()),
                message: None,
                timestamp_ms: Self::now_ms(),
                data: None,
            },
        );
        Ok(body.result.unwrap_or(Value::Null))
    }

    fn call_silent_internal(&mut self, method: &str, params: Value) -> Result<Value> {
        self.check_circuit_before_call()?;

        let req = JsonRpcRequest {
            jsonrpc: "2.0",
            id: self.id_seq,
            method,
            params,
        };
        self.id_seq = self.id_seq.saturating_add(1);

        let req_json = serde_json::to_value(&req).context("serialize request failed")?;
        let max_attempts = self.retry_policy.max_attempts.max(1);
        let mut response = None;
        let mut last_error_message = None::<String>;

        for attempt in 1..=max_attempts {
            match ureq::post(&self.endpoint)
                .set("content-type", "application/json")
                .send_json(req_json.clone())
            {
                Ok(resp) => {
                    response = Some(resp);
                    break;
                }
                Err(ureq::Error::Status(status, resp)) => {
                    let body = resp.into_string().unwrap_or_default();
                    self.record_request_failure();
                    last_error_message = Some(format!(
                        "http request failed: status={} body={}",
                        status, body
                    ));
                    let retryable = self.is_retryable_http_status(status);
                    if retryable && attempt < max_attempts {
                        let wait_ms = self.retry_backoff_ms(attempt);
                        thread::sleep(Duration::from_millis(wait_ms));
                        continue;
                    }
                    bail!("http request failed: status={} body={}", status, body);
                }
                Err(err) => {
                    self.record_request_failure();
                    last_error_message = Some(format!("http request transport error: {}", err));
                    if attempt < max_attempts {
                        let wait_ms = self.retry_backoff_ms(attempt);
                        thread::sleep(Duration::from_millis(wait_ms));
                        continue;
                    }
                    bail!("http request transport error: {}", err);
                }
            }
        }

        let response = response.context(
            last_error_message.unwrap_or_else(|| "request attempts exhausted".to_string()),
        )?;
        let body: JsonRpcResponse = response
            .into_json()
            .context("decode json-rpc response failed")?;
        if let Some(err) = body.error {
            self.record_request_failure();
            bail!("rpc error {}: {}", err.code, err.message);
        }
        self.record_request_success();
        Ok(body.result.unwrap_or(Value::Null))
    }

    pub fn call(&mut self, method: &str, params: Value) -> Result<Value> {
        self.call_silent_internal(method, params)
    }

    pub fn get_surface_map(&mut self) -> Result<Value> {
        self.call("novovm_getSurfaceMap", serde_json::json!({}))
    }

    pub fn get_method_domain(&mut self, method: &str) -> Result<String> {
        let out = self.call(
            "novovm_getMethodDomain",
            serde_json::json!({ "method": method }),
        )?;
        Ok(out
            .get("domain")
            .and_then(Value::as_str)
            .unwrap_or("unknown")
            .to_string())
    }

    pub fn eth_chain_id(&mut self) -> Result<String> {
        let out = self.call("eth_chainId", serde_json::json!([]))?;
        Ok(out.as_str().unwrap_or("0x0").to_string())
    }

    pub fn eth_block_number(&mut self) -> Result<String> {
        let out = self.call("eth_blockNumber", serde_json::json!([]))?;
        Ok(out.as_str().unwrap_or("0x0").to_string())
    }

    pub fn eth_get_balance(&mut self, address: &str, block_tag: &str) -> Result<String> {
        let out = self.call("eth_getBalance", serde_json::json!([address, block_tag]))?;
        Ok(out.as_str().unwrap_or("0x0").to_string())
    }

    pub fn eth_send_raw_transaction(&mut self, raw_tx: &str) -> Result<String> {
        let out = self.call("eth_sendRawTransaction", serde_json::json!([raw_tx]))?;
        Ok(out.as_str().unwrap_or_default().to_string())
    }

    // WEB3003 DAO
    pub fn web3003_list_proposals(
        &mut self,
        status: Option<&str>,
        limit: Option<u32>,
        cursor: Option<&str>,
    ) -> Result<Value> {
        self.call(
            "web3003_listProposals",
            serde_json::json!([{
                "status": status,
                "limit": limit,
                "cursor": cursor
            }]),
        )
    }

    pub fn web3003_get_proposal(&mut self, proposal_id: &str) -> Result<Value> {
        self.call(
            "web3003_getProposal",
            serde_json::json!([{ "proposal_id": proposal_id }]),
        )
    }

    pub fn web3003_cast_vote(
        &mut self,
        proposal_id: &str,
        voter: &str,
        vote: &str,
        weight: Option<&str>,
    ) -> Result<Value> {
        self.call(
            "web3003_castVote",
            serde_json::json!([{
                "proposal_id": proposal_id,
                "voter": voter,
                "vote": vote,
                "weight": weight
            }]),
        )
    }

    pub fn web3003_get_vote_receipt(&mut self, proposal_id: &str, voter: &str) -> Result<Value> {
        self.call(
            "web3003_getVoteReceipt",
            serde_json::json!([{ "proposal_id": proposal_id, "voter": voter }]),
        )
    }

    // WEB3009 DEX (AMM atomic swap)
    pub fn web3009_get_pool_state(&mut self, pool_id: &str) -> Result<Value> {
        self.call(
            "web3009_getPoolState",
            serde_json::json!([{ "pool_id": pool_id }]),
        )
    }

    pub fn web3009_quote_swap(
        &mut self,
        pool_id: &str,
        token_in: &str,
        token_out: &str,
        amount_in: &str,
        slippage_bps: Option<u32>,
    ) -> Result<Value> {
        self.call(
            "web3009_quoteSwap",
            serde_json::json!([{
                "pool_id": pool_id,
                "token_in": token_in,
                "token_out": token_out,
                "amount_in": amount_in,
                "slippage_bps": slippage_bps
            }]),
        )
    }

    pub fn web3009_build_atomic_swap(
        &mut self,
        uca_id: Option<&str>,
        pool_id: &str,
        token_in: &str,
        token_out: &str,
        amount_in: &str,
        min_amount_out: &str,
        deadline_unix: u64,
    ) -> Result<Value> {
        self.call(
            "web3009_buildAtomicSwap",
            serde_json::json!([{
                "uca_id": uca_id,
                "pool_id": pool_id,
                "token_in": token_in,
                "token_out": token_out,
                "amount_in": amount_in,
                "min_amount_out": min_amount_out,
                "deadline_unix": deadline_unix
            }]),
        )
    }

    pub fn web3009_execute_atomic_swap(
        &mut self,
        signed_intent: &str,
        broadcast: Option<bool>,
    ) -> Result<Value> {
        self.call(
            "web3009_executeAtomicSwap",
            serde_json::json!([{
                "signed_intent": signed_intent,
                "broadcast": broadcast.unwrap_or(true)
            }]),
        )
    }

    // Dual-track price display
    pub fn get_dual_track_price(&mut self, symbol_or_pair: &str) -> Result<Value> {
        self.call(
            "novovm_getDualTrackPrice",
            serde_json::json!([{ "symbol_or_pair": symbol_or_pair }]),
        )
    }

    pub fn get_dual_track_prices(&mut self, symbols_or_pairs: &[String]) -> Result<Value> {
        self.call(
            "novovm_getDualTrackPrices",
            serde_json::json!([{ "symbols_or_pairs": symbols_or_pairs }]),
        )
    }

    // Multi-currency query/transfer (mainnet + plugin + external tool layer)
    pub fn wallet_get_portfolio(
        &mut self,
        uca_id: Option<&str>,
        wallet_address: Option<&str>,
        include_domains: Option<&[String]>,
    ) -> Result<Value> {
        self.call(
            "wallet_getPortfolio",
            serde_json::json!([{
                "ucaId": uca_id,
                "walletAddress": wallet_address,
                "includeDomains": include_domains
            }]),
        )
    }

    pub fn wallet_get_asset_balance(
        &mut self,
        domain: &str,
        chain: &str,
        standard: &str,
        asset_id: &str,
        owner: &str,
    ) -> Result<Value> {
        self.call(
            "wallet_getAssetBalance",
            serde_json::json!([{
                "domain": domain,
                "chain": chain,
                "standard": standard,
                "assetId": asset_id,
                "owner": owner
            }]),
        )
    }

    pub fn wallet_build_asset_transfer(
        &mut self,
        domain: &str,
        chain: &str,
        standard: &str,
        asset_id: &str,
        from: &str,
        to: &str,
        amount: &str,
        memo: Option<&str>,
    ) -> Result<Value> {
        self.call(
            "wallet_buildAssetTransfer",
            serde_json::json!([{
                "domain": domain,
                "chain": chain,
                "standard": standard,
                "assetId": asset_id,
                "from": from,
                "to": to,
                "amount": amount,
                "memo": memo
            }]),
        )
    }

    pub fn wallet_submit_asset_transfer(
        &mut self,
        domain: &str,
        chain: &str,
        signed_payload: &str,
    ) -> Result<Value> {
        self.call(
            "wallet_submitAssetTransfer",
            serde_json::json!([{
                "domain": domain,
                "chain": chain,
                "signedPayload": signed_payload
            }]),
        )
    }

    pub fn wallet_transfer_with_key_lite_signer<S, FP>(
        &mut self,
        transfer: WalletTransferInput,
        wait_for_final: bool,
        poll_interval_ms: u64,
        max_polls: u32,
        key_lite_signer: &S,
        intent_ttl_ms: u64,
        mut on_progress: FP,
    ) -> Result<WalletTransferWithSignerResult>
    where
        S: KeyLiteSigner,
        FP: FnMut(&ProgressEvent),
    {
        self.wallet_transfer_with_key_lite_signer_and_status(
            transfer,
            wait_for_final,
            poll_interval_ms,
            max_polls,
            key_lite_signer,
            intent_ttl_ms,
            |x| on_progress(x),
            |_| {},
        )
    }

    pub fn wallet_transfer_with_key_lite_signer_and_status<S, FP, FS>(
        &mut self,
        transfer: WalletTransferInput,
        wait_for_final: bool,
        poll_interval_ms: u64,
        max_polls: u32,
        key_lite_signer: &S,
        intent_ttl_ms: u64,
        mut on_progress: FP,
        mut on_status: FS,
    ) -> Result<WalletTransferWithSignerResult>
    where
        S: KeyLiteSigner,
        FP: FnMut(&ProgressEvent),
        FS: FnMut(&TxStatusEvent),
    {
        self.wallet_transfer_with_signer_and_status(
            transfer,
            wait_for_final,
            poll_interval_ms,
            max_polls,
            |req| Self::sign_transfer_request_with_key_lite(key_lite_signer, req, intent_ttl_ms),
            |x| on_progress(x),
            |x| on_status(x),
        )
    }

    pub fn wallet_transfer_with_airgap_qr_bridge<B, FP>(
        &mut self,
        transfer: WalletTransferInput,
        wait_for_final: bool,
        poll_interval_ms: u64,
        max_polls: u32,
        qr_bridge: &B,
        max_payload_chars: usize,
        qr_timeout_ms: u64,
        intent_ttl_ms: u64,
        mut on_progress: FP,
    ) -> Result<WalletTransferWithSignerResult>
    where
        B: QrFramesBridge,
        FP: FnMut(&ProgressEvent),
    {
        self.wallet_transfer_with_airgap_qr_bridge_and_status(
            transfer,
            wait_for_final,
            poll_interval_ms,
            max_polls,
            qr_bridge,
            max_payload_chars,
            qr_timeout_ms,
            intent_ttl_ms,
            |x| on_progress(x),
            |_| {},
        )
    }

    #[allow(clippy::too_many_arguments)]
    pub fn wallet_transfer_with_airgap_qr_bridge_and_status<B, FP, FS>(
        &mut self,
        transfer: WalletTransferInput,
        wait_for_final: bool,
        poll_interval_ms: u64,
        max_polls: u32,
        qr_bridge: &B,
        max_payload_chars: usize,
        qr_timeout_ms: u64,
        intent_ttl_ms: u64,
        mut on_progress: FP,
        mut on_status: FS,
    ) -> Result<WalletTransferWithSignerResult>
    where
        B: QrFramesBridge,
        FP: FnMut(&ProgressEvent),
        FS: FnMut(&TxStatusEvent),
    {
        self.wallet_transfer_with_signer_and_status(
            transfer,
            wait_for_final,
            poll_interval_ms,
            max_polls,
            |req| {
                Self::sign_transfer_request_via_airgap_qr_bridge(
                    qr_bridge,
                    req,
                    max_payload_chars,
                    qr_timeout_ms,
                    intent_ttl_ms,
                )
            },
            |x| on_progress(x),
            |x| on_status(x),
        )
    }

    pub fn wallet_transfer_with_usb_session_bridge<B, FP>(
        &mut self,
        transfer: WalletTransferInput,
        wait_for_final: bool,
        poll_interval_ms: u64,
        max_polls: u32,
        usb_bridge: &B,
        usb_timeout_ms: u64,
        intent_ttl_ms: u64,
        mut on_progress: FP,
    ) -> Result<WalletTransferWithSignerResult>
    where
        B: UsbSessionBridge,
        FP: FnMut(&ProgressEvent),
    {
        self.wallet_transfer_with_usb_session_bridge_and_status(
            transfer,
            wait_for_final,
            poll_interval_ms,
            max_polls,
            usb_bridge,
            usb_timeout_ms,
            intent_ttl_ms,
            |x| on_progress(x),
            |_| {},
        )
    }

    #[allow(clippy::too_many_arguments)]
    pub fn wallet_transfer_with_usb_session_bridge_and_status<B, FP, FS>(
        &mut self,
        transfer: WalletTransferInput,
        wait_for_final: bool,
        poll_interval_ms: u64,
        max_polls: u32,
        usb_bridge: &B,
        usb_timeout_ms: u64,
        intent_ttl_ms: u64,
        mut on_progress: FP,
        mut on_status: FS,
    ) -> Result<WalletTransferWithSignerResult>
    where
        B: UsbSessionBridge,
        FP: FnMut(&ProgressEvent),
        FS: FnMut(&TxStatusEvent),
    {
        self.wallet_transfer_with_signer_and_status(
            transfer,
            wait_for_final,
            poll_interval_ms,
            max_polls,
            |req| {
                Self::sign_transfer_request_via_usb_session_bridge(
                    usb_bridge,
                    req,
                    usb_timeout_ms,
                    intent_ttl_ms,
                )
            },
            |x| on_progress(x),
            |x| on_status(x),
        )
    }

    pub fn wallet_transfer_with_signer<FSign, FP>(
        &mut self,
        transfer: WalletTransferInput,
        wait_for_final: bool,
        poll_interval_ms: u64,
        max_polls: u32,
        mut signer: FSign,
        mut on_progress: FP,
    ) -> Result<WalletTransferWithSignerResult>
    where
        FSign: FnMut(&TransferSignRequest) -> Result<TransferSignResult>,
        FP: FnMut(&ProgressEvent),
    {
        self.wallet_transfer_with_signer_and_status(
            transfer,
            wait_for_final,
            poll_interval_ms,
            max_polls,
            |x| signer(x),
            |x| on_progress(x),
            |_| {},
        )
    }

    pub fn wallet_transfer_with_signer_and_status<FSign, FP, FS>(
        &mut self,
        transfer: WalletTransferInput,
        wait_for_final: bool,
        poll_interval_ms: u64,
        max_polls: u32,
        mut signer: FSign,
        mut on_progress: FP,
        mut on_status: FS,
    ) -> Result<WalletTransferWithSignerResult>
    where
        FSign: FnMut(&TransferSignRequest) -> Result<TransferSignResult>,
        FP: FnMut(&ProgressEvent),
        FS: FnMut(&TxStatusEvent),
    {
        let flow_id = format!("tx-{}-{}", Self::now_ms(), self.id_seq);
        self.emit_progress(
            &mut on_progress,
            ProgressEvent {
                flow_id: flow_id.clone(),
                kind: "tx".to_string(),
                stage: "start".to_string(),
                percent: 0,
                method: Some("wallet_transfer_with_signer".to_string()),
                message: None,
                timestamp_ms: Self::now_ms(),
                data: Some(serde_json::json!({
                    "domain": transfer.domain.clone(),
                    "chain": transfer.chain.clone()
                })),
            },
        );

        self.emit_progress(
            &mut on_progress,
            ProgressEvent {
                flow_id: flow_id.clone(),
                kind: "tx".to_string(),
                stage: "request_sent".to_string(),
                percent: 12,
                method: Some("wallet_buildAssetTransfer".to_string()),
                message: None,
                timestamp_ms: Self::now_ms(),
                data: None,
            },
        );
        let built = self.wallet_build_asset_transfer(
            &transfer.domain,
            &transfer.chain,
            &transfer.standard,
            &transfer.asset_id,
            &transfer.from,
            &transfer.to,
            &transfer.amount,
            transfer.memo.as_deref(),
        )?;
        self.emit_progress(
            &mut on_progress,
            ProgressEvent {
                flow_id: flow_id.clone(),
                kind: "tx".to_string(),
                stage: "response_received".to_string(),
                percent: 28,
                method: Some("wallet_buildAssetTransfer".to_string()),
                message: None,
                timestamp_ms: Self::now_ms(),
                data: Some(built.clone()),
            },
        );

        let built_domain =
            Self::pick_string(&built, &["domain"]).unwrap_or_else(|| transfer.domain.clone());
        let built_chain =
            Self::pick_string(&built, &["chain"]).unwrap_or_else(|| transfer.chain.clone());
        let unsigned_payload = Self::pick_string(&built, &["unsignedPayload", "unsigned_payload"]);
        let sign_intent_id = Self::pick_string(&built, &["signIntentId", "sign_intent_id"]);
        let Some(unsigned_payload) = unsigned_payload else {
            self.emit_progress(
                &mut on_progress,
                ProgressEvent {
                    flow_id: flow_id.clone(),
                    kind: "tx".to_string(),
                    stage: "failed".to_string(),
                    percent: 100,
                    method: Some("wallet_buildAssetTransfer".to_string()),
                    message: Some("missing unsignedPayload in build response".to_string()),
                    timestamp_ms: Self::now_ms(),
                    data: Some(built.clone()),
                },
            );
            bail!("missing unsignedPayload in build response");
        };

        let sign_request = TransferSignRequest {
            domain: built_domain.clone(),
            chain: built_chain.clone(),
            unsigned_payload: unsigned_payload.clone(),
            sign_intent_id: sign_intent_id.clone(),
            transfer,
        };

        self.emit_progress(
            &mut on_progress,
            ProgressEvent {
                flow_id: flow_id.clone(),
                kind: "tx".to_string(),
                stage: "request_sent".to_string(),
                percent: 42,
                method: Some("signer.signTransfer".to_string()),
                message: None,
                timestamp_ms: Self::now_ms(),
                data: Some(serde_json::json!({
                    "signIntentId": sign_intent_id
                })),
            },
        );
        let sign_result = signer(&sign_request)?;
        if sign_result.signed_payload.trim().is_empty() {
            self.emit_progress(
                &mut on_progress,
                ProgressEvent {
                    flow_id: flow_id.clone(),
                    kind: "tx".to_string(),
                    stage: "failed".to_string(),
                    percent: 100,
                    method: Some("signer.signTransfer".to_string()),
                    message: Some("signer did not return signed_payload".to_string()),
                    timestamp_ms: Self::now_ms(),
                    data: None,
                },
            );
            bail!("signer did not return signed_payload");
        }
        self.emit_progress(
            &mut on_progress,
            ProgressEvent {
                flow_id: flow_id.clone(),
                kind: "tx".to_string(),
                stage: "response_received".to_string(),
                percent: 58,
                method: Some("signer.signTransfer".to_string()),
                message: None,
                timestamp_ms: Self::now_ms(),
                data: Some(serde_json::json!({
                    "signerMode": sign_result.signer_mode,
                    "signature": sign_result.signature
                })),
            },
        );

        self.emit_progress(
            &mut on_progress,
            ProgressEvent {
                flow_id: flow_id.clone(),
                kind: "tx".to_string(),
                stage: "request_sent".to_string(),
                percent: 70,
                method: Some("wallet_submitAssetTransfer".to_string()),
                message: None,
                timestamp_ms: Self::now_ms(),
                data: None,
            },
        );
        let submit = self.wallet_submit_asset_transfer(
            &built_domain,
            &built_chain,
            &sign_result.signed_payload,
        )?;
        let submit_status_summary = Self::build_tx_status_summary(
            submit.get("status").and_then(Value::as_str),
            None,
            Some("submitted"),
        );
        if let Some(tx_hash) = Self::pick_string(&submit, &["txHash", "tx_hash"]) {
            self.emit_status(
                &mut on_status,
                TxStatusEvent {
                    flow_id: flow_id.clone(),
                    domain: built_domain.clone(),
                    chain: built_chain.clone(),
                    tx_hash,
                    raw_status: submit_status_summary.raw_status.clone(),
                    canonical_status: submit_status_summary.canonical_status.clone(),
                    status_label: submit_status_summary.status_label.clone(),
                    receipt: submit_status_summary.receipt.clone(),
                    timestamp_ms: Self::now_ms(),
                },
            );
        }
        self.emit_progress(
            &mut on_progress,
            ProgressEvent {
                flow_id: flow_id.clone(),
                kind: "tx".to_string(),
                stage: "submitted".to_string(),
                percent: 78,
                method: Some("wallet_submitAssetTransfer".to_string()),
                message: None,
                timestamp_ms: Self::now_ms(),
                data: Some(serde_json::json!({
                    "submit": submit.clone(),
                    "canonicalStatus": submit_status_summary.canonical_status.clone(),
                    "statusLabel": submit_status_summary.status_label.clone()
                })),
            },
        );

        if !wait_for_final {
            self.emit_progress(
                &mut on_progress,
                ProgressEvent {
                    flow_id: flow_id.clone(),
                    kind: "tx".to_string(),
                    stage: "done".to_string(),
                    percent: 100,
                    method: Some("wallet_transfer_with_signer".to_string()),
                    message: None,
                    timestamp_ms: Self::now_ms(),
                    data: None,
                },
            );
            return Ok(WalletTransferWithSignerResult {
                built,
                sign_request: serde_json::to_value(&sign_request)
                    .context("serialize sign_request failed")?,
                signed_payload: sign_result.signed_payload,
                submit,
                submit_status_summary,
                final_status: None,
                final_status_summary: None,
            });
        }

        let tx_hash = Self::pick_string(&submit, &["txHash", "tx_hash"]);
        let Some(tx_hash) = tx_hash else {
            self.emit_progress(
                &mut on_progress,
                ProgressEvent {
                    flow_id: flow_id.clone(),
                    kind: "tx".to_string(),
                    stage: "failed".to_string(),
                    percent: 100,
                    method: Some("wallet_submitAssetTransfer".to_string()),
                    message: Some("missing txHash in submit response".to_string()),
                    timestamp_ms: Self::now_ms(),
                    data: Some(submit.clone()),
                },
            );
            bail!("missing txHash in submit response");
        };

        for i in 0..max_polls {
            thread::sleep(Duration::from_millis(poll_interval_ms));
            let status = self.wallet_get_asset_tx_status(&built_domain, &built_chain, &tx_hash)?;
            let polled_status_summary = Self::build_tx_status_summary(
                status.get("status").and_then(Value::as_str),
                status.get("receipt").cloned(),
                Some("pending"),
            );
            self.emit_status(
                &mut on_status,
                TxStatusEvent {
                    flow_id: flow_id.clone(),
                    domain: built_domain.clone(),
                    chain: built_chain.clone(),
                    tx_hash: tx_hash.clone(),
                    raw_status: polled_status_summary.raw_status.clone(),
                    canonical_status: polled_status_summary.canonical_status.clone(),
                    status_label: polled_status_summary.status_label.clone(),
                    receipt: polled_status_summary.receipt.clone(),
                    timestamp_ms: Self::now_ms(),
                },
            );
            let raw_percent = u16::saturating_add(80, i as u16);
            let percent = u8::min(95, u8::try_from(raw_percent).unwrap_or(95));
            self.emit_progress(
                &mut on_progress,
                ProgressEvent {
                    flow_id: flow_id.clone(),
                    kind: "tx".to_string(),
                    stage: "polling".to_string(),
                    percent,
                    method: Some("wallet_getAssetTxStatus".to_string()),
                    message: None,
                    timestamp_ms: Self::now_ms(),
                    data: Some(serde_json::json!({
                        "status": status.clone(),
                        "canonicalStatus": polled_status_summary.canonical_status.clone(),
                        "statusLabel": polled_status_summary.status_label.clone()
                    })),
                },
            );

            if polled_status_summary.canonical_status == CanonicalTxStatus::Confirmed {
                self.emit_progress(
                    &mut on_progress,
                    ProgressEvent {
                        flow_id: flow_id.clone(),
                        kind: "tx".to_string(),
                        stage: "confirmed".to_string(),
                        percent: 100,
                        method: Some("wallet_getAssetTxStatus".to_string()),
                        message: None,
                        timestamp_ms: Self::now_ms(),
                        data: Some(serde_json::json!({
                            "status": status.clone(),
                            "canonicalStatus": polled_status_summary.canonical_status.clone(),
                            "statusLabel": polled_status_summary.status_label.clone()
                        })),
                    },
                );
                return Ok(WalletTransferWithSignerResult {
                    built,
                    sign_request: serde_json::to_value(&sign_request)
                        .context("serialize sign_request failed")?,
                    signed_payload: sign_result.signed_payload,
                    submit,
                    submit_status_summary,
                    final_status: Some(status),
                    final_status_summary: Some(polled_status_summary),
                });
            }

            if polled_status_summary.canonical_status == CanonicalTxStatus::Failed {
                self.emit_progress(
                    &mut on_progress,
                    ProgressEvent {
                        flow_id: flow_id.clone(),
                        kind: "tx".to_string(),
                        stage: "failed".to_string(),
                        percent: 100,
                        method: Some("wallet_getAssetTxStatus".to_string()),
                        message: Some(format!(
                            "transaction failed: {}",
                            polled_status_summary.raw_status
                        )),
                        timestamp_ms: Self::now_ms(),
                        data: Some(serde_json::json!({
                            "status": status.clone(),
                            "canonicalStatus": polled_status_summary.canonical_status.clone(),
                            "statusLabel": polled_status_summary.status_label.clone()
                        })),
                    },
                );
                bail!("transaction failed: {}", polled_status_summary.raw_status);
            }
        }

        self.emit_progress(
            &mut on_progress,
            ProgressEvent {
                flow_id: flow_id.clone(),
                kind: "tx".to_string(),
                stage: "failed".to_string(),
                percent: 100,
                method: Some("wallet_getAssetTxStatus".to_string()),
                message: Some("transaction tracking timeout".to_string()),
                timestamp_ms: Self::now_ms(),
                data: None,
            },
        );
        bail!("transaction tracking timeout");
    }

    pub fn wallet_submit_asset_transfer_with_progress<F>(
        &mut self,
        domain: &str,
        chain: &str,
        signed_payload: &str,
        wait_for_final: bool,
        poll_interval_ms: u64,
        max_polls: u32,
        mut on_progress: F,
    ) -> Result<WalletSubmitWithProgressResult>
    where
        F: FnMut(&ProgressEvent),
    {
        self.wallet_submit_asset_transfer_with_progress_and_status(
            domain,
            chain,
            signed_payload,
            wait_for_final,
            poll_interval_ms,
            max_polls,
            |x| on_progress(x),
            |_| {},
        )
    }

    pub fn wallet_submit_asset_transfer_with_progress_and_status<FP, FS>(
        &mut self,
        domain: &str,
        chain: &str,
        signed_payload: &str,
        wait_for_final: bool,
        poll_interval_ms: u64,
        max_polls: u32,
        mut on_progress: FP,
        mut on_status: FS,
    ) -> Result<WalletSubmitWithProgressResult>
    where
        FP: FnMut(&ProgressEvent),
        FS: FnMut(&TxStatusEvent),
    {
        let flow_id = format!("tx-{}-{}", Self::now_ms(), self.id_seq);
        self.emit_progress(
            &mut on_progress,
            ProgressEvent {
                flow_id: flow_id.clone(),
                kind: "tx".to_string(),
                stage: "start".to_string(),
                percent: 0,
                method: Some("wallet_submitAssetTransfer".to_string()),
                message: None,
                timestamp_ms: Self::now_ms(),
                data: Some(serde_json::json!({ "domain": domain, "chain": chain })),
            },
        );

        let submit = self.wallet_submit_asset_transfer(domain, chain, signed_payload)?;
        let submit_status_summary = Self::build_tx_status_summary(
            submit.get("status").and_then(Value::as_str),
            None,
            Some("submitted"),
        );
        if let Some(tx_hash) = submit.get("txHash").and_then(Value::as_str) {
            self.emit_status(
                &mut on_status,
                TxStatusEvent {
                    flow_id: flow_id.clone(),
                    domain: domain.to_string(),
                    chain: chain.to_string(),
                    tx_hash: tx_hash.to_string(),
                    raw_status: submit_status_summary.raw_status.clone(),
                    canonical_status: submit_status_summary.canonical_status.clone(),
                    status_label: submit_status_summary.status_label.clone(),
                    receipt: submit_status_summary.receipt.clone(),
                    timestamp_ms: Self::now_ms(),
                },
            );
        }
        self.emit_progress(
            &mut on_progress,
            ProgressEvent {
                flow_id: flow_id.clone(),
                kind: "tx".to_string(),
                stage: "submitted".to_string(),
                percent: 35,
                method: Some("wallet_submitAssetTransfer".to_string()),
                message: None,
                timestamp_ms: Self::now_ms(),
                data: Some(serde_json::json!({
                    "submit": submit.clone(),
                    "canonicalStatus": submit_status_summary.canonical_status.clone(),
                    "statusLabel": submit_status_summary.status_label.clone()
                })),
            },
        );

        if !wait_for_final {
            self.emit_progress(
                &mut on_progress,
                ProgressEvent {
                    flow_id,
                    kind: "tx".to_string(),
                    stage: "done".to_string(),
                    percent: 100,
                    method: Some("wallet_submitAssetTransfer".to_string()),
                    message: None,
                    timestamp_ms: Self::now_ms(),
                    data: None,
                },
            );
            return Ok(WalletSubmitWithProgressResult {
                submit,
                submit_status_summary,
                final_status: None,
                final_status_summary: None,
            });
        }

        let tx_hash = submit
            .get("txHash")
            .and_then(Value::as_str)
            .map(|s| s.to_string());
        let Some(tx_hash) = tx_hash else {
            self.emit_progress(
                &mut on_progress,
                ProgressEvent {
                    flow_id: flow_id.clone(),
                    kind: "tx".to_string(),
                    stage: "failed".to_string(),
                    percent: 100,
                    method: Some("wallet_submitAssetTransfer".to_string()),
                    message: Some("missing txHash in submit response".to_string()),
                    timestamp_ms: Self::now_ms(),
                    data: Some(submit.clone()),
                },
            );
            bail!("missing txHash in submit response");
        };

        for i in 0..max_polls {
            thread::sleep(Duration::from_millis(poll_interval_ms));
            let status = self.wallet_get_asset_tx_status(domain, chain, &tx_hash)?;
            let polled_status_summary = Self::build_tx_status_summary(
                status.get("status").and_then(Value::as_str),
                status.get("receipt").cloned(),
                Some("pending"),
            );
            self.emit_status(
                &mut on_status,
                TxStatusEvent {
                    flow_id: flow_id.clone(),
                    domain: domain.to_string(),
                    chain: chain.to_string(),
                    tx_hash: tx_hash.clone(),
                    raw_status: polled_status_summary.raw_status.clone(),
                    canonical_status: polled_status_summary.canonical_status.clone(),
                    status_label: polled_status_summary.status_label.clone(),
                    receipt: polled_status_summary.receipt.clone(),
                    timestamp_ms: Self::now_ms(),
                },
            );
            let raw_percent = u16::saturating_add(40, i as u16);
            let percent = u8::min(95, u8::try_from(raw_percent).unwrap_or(95));
            self.emit_progress(
                &mut on_progress,
                ProgressEvent {
                    flow_id: flow_id.clone(),
                    kind: "tx".to_string(),
                    stage: "polling".to_string(),
                    percent,
                    method: Some("wallet_getAssetTxStatus".to_string()),
                    message: None,
                    timestamp_ms: Self::now_ms(),
                    data: Some(serde_json::json!({
                        "status": status.clone(),
                        "canonicalStatus": polled_status_summary.canonical_status.clone(),
                        "statusLabel": polled_status_summary.status_label.clone()
                    })),
                },
            );

            if polled_status_summary.canonical_status == CanonicalTxStatus::Confirmed {
                self.emit_progress(
                    &mut on_progress,
                    ProgressEvent {
                        flow_id: flow_id.clone(),
                        kind: "tx".to_string(),
                        stage: "confirmed".to_string(),
                        percent: 100,
                        method: Some("wallet_getAssetTxStatus".to_string()),
                        message: None,
                        timestamp_ms: Self::now_ms(),
                        data: Some(serde_json::json!({
                            "status": status.clone(),
                            "canonicalStatus": polled_status_summary.canonical_status.clone(),
                            "statusLabel": polled_status_summary.status_label.clone()
                        })),
                    },
                );
                return Ok(WalletSubmitWithProgressResult {
                    submit,
                    submit_status_summary,
                    final_status: Some(status),
                    final_status_summary: Some(polled_status_summary),
                });
            }

            if polled_status_summary.canonical_status == CanonicalTxStatus::Failed {
                self.emit_progress(
                    &mut on_progress,
                    ProgressEvent {
                        flow_id: flow_id.clone(),
                        kind: "tx".to_string(),
                        stage: "failed".to_string(),
                        percent: 100,
                        method: Some("wallet_getAssetTxStatus".to_string()),
                        message: Some(format!(
                            "transaction failed: {}",
                            polled_status_summary.raw_status
                        )),
                        timestamp_ms: Self::now_ms(),
                        data: Some(serde_json::json!({
                            "status": status.clone(),
                            "canonicalStatus": polled_status_summary.canonical_status.clone(),
                            "statusLabel": polled_status_summary.status_label.clone()
                        })),
                    },
                );
                bail!("transaction failed: {}", polled_status_summary.raw_status);
            }
        }

        self.emit_progress(
            &mut on_progress,
            ProgressEvent {
                flow_id,
                kind: "tx".to_string(),
                stage: "failed".to_string(),
                percent: 100,
                method: Some("wallet_getAssetTxStatus".to_string()),
                message: Some("transaction tracking timeout".to_string()),
                timestamp_ms: Self::now_ms(),
                data: None,
            },
        );
        bail!("transaction tracking timeout");
    }

    pub fn wallet_get_asset_tx_status(
        &mut self,
        domain: &str,
        chain: &str,
        tx_hash: &str,
    ) -> Result<Value> {
        self.call(
            "wallet_getAssetTxStatus",
            serde_json::json!([{
                "domain": domain,
                "chain": chain,
                "txHash": tx_hash
            }]),
        )
    }

    // External chain tool (for non-hosted chains)
    pub fn wallet_ext_get_balance(
        &mut self,
        connector: &str,
        chain: &str,
        asset_id: &str,
        owner: &str,
    ) -> Result<Value> {
        self.call(
            "wallet_ext_getBalance",
            serde_json::json!([{
                "connector": connector,
                "chain": chain,
                "assetId": asset_id,
                "owner": owner
            }]),
        )
    }

    pub fn wallet_ext_build_unsigned_transfer(
        &mut self,
        connector: &str,
        chain: &str,
        asset_id: &str,
        from: &str,
        to: &str,
        amount: &str,
    ) -> Result<Value> {
        self.call(
            "wallet_ext_buildUnsignedTransfer",
            serde_json::json!([{
                "connector": connector,
                "chain": chain,
                "assetId": asset_id,
                "from": from,
                "to": to,
                "amount": amount
            }]),
        )
    }

    pub fn wallet_ext_broadcast_signed_tx(
        &mut self,
        connector: &str,
        chain: &str,
        signed_payload: &str,
    ) -> Result<Value> {
        self.call(
            "wallet_ext_broadcastSignedTx",
            serde_json::json!([{
                "connector": connector,
                "chain": chain,
                "signedPayload": signed_payload
            }]),
        )
    }

    // Core SDK auto-upgrade control plane
    pub fn sdk_get_upgrade_policy(&mut self) -> Result<Value> {
        self.call("sdk_getUpgradePolicy", serde_json::json!([]))
    }

    pub fn sdk_set_upgrade_policy(
        &mut self,
        auto_upgrade_enabled: bool,
        channel: &str,
        allow_major_upgrade: bool,
        offline_bundle_only: bool,
        pinned_version: Option<&str>,
    ) -> Result<Value> {
        self.call(
            "sdk_setUpgradePolicy",
            serde_json::json!([{
                "autoUpgradeEnabled": auto_upgrade_enabled,
                "channel": channel,
                "allowMajorUpgrade": allow_major_upgrade,
                "offlineBundleOnly": offline_bundle_only,
                "pinnedVersion": pinned_version
            }]),
        )
    }

    pub fn sdk_get_current_versions(&mut self) -> Result<Value> {
        self.call("sdk_getCurrentVersions", serde_json::json!([]))
    }

    pub fn sdk_check_for_update(&mut self, channel: Option<&str>) -> Result<Value> {
        self.call(
            "sdk_checkForUpdate",
            serde_json::json!([{ "channel": channel }]),
        )
    }

    pub fn sdk_apply_update(
        &mut self,
        channel: Option<&str>,
        package_names: Option<&[String]>,
        offline_bundle_path: Option<&str>,
    ) -> Result<Value> {
        self.call(
            "sdk_applyUpdate",
            serde_json::json!([{
                "channel": channel,
                "packageNames": package_names,
                "offlineBundlePath": offline_bundle_path
            }]),
        )
    }

    // UCA + Persona account graph
    pub fn wallet_create_uca(
        &mut self,
        uca_id: Option<&str>,
        display_name: Option<&str>,
        locale: Option<&str>,
        tags: Option<&[String]>,
        metadata: Option<&Value>,
    ) -> Result<Value> {
        self.call(
            "wallet_createUca",
            serde_json::json!([{
                "ucaId": uca_id,
                "displayName": display_name,
                "locale": locale,
                "tags": tags,
                "metadata": metadata
            }]),
        )
    }

    pub fn wallet_get_uca(&mut self, uca_id: &str) -> Result<Value> {
        self.call("wallet_getUca", serde_json::json!([{ "ucaId": uca_id }]))
    }

    pub fn wallet_list_ucas(&mut self, cursor: Option<&str>, limit: Option<u32>) -> Result<Value> {
        self.call(
            "wallet_listUcas",
            serde_json::json!([{
                "cursor": cursor,
                "limit": limit
            }]),
        )
    }

    pub fn wallet_update_uca(
        &mut self,
        uca_id: &str,
        display_name: Option<&str>,
        locale: Option<&str>,
        tags: Option<&[String]>,
        metadata: Option<&Value>,
    ) -> Result<Value> {
        self.call(
            "wallet_updateUca",
            serde_json::json!([{
                "ucaId": uca_id,
                "displayName": display_name,
                "locale": locale,
                "tags": tags,
                "metadata": metadata
            }]),
        )
    }

    pub fn wallet_delete_uca(&mut self, uca_id: &str) -> Result<Value> {
        self.call("wallet_deleteUca", serde_json::json!([{ "ucaId": uca_id }]))
    }

    pub fn wallet_bind_persona(
        &mut self,
        uca_id: &str,
        domain: &str,
        chain_namespace: Option<&str>,
        chain_id: &str,
        address: &str,
        key_profile: Option<&str>,
        label: Option<&str>,
        set_default: Option<bool>,
        extra: Option<&Value>,
    ) -> Result<Value> {
        self.call(
            "wallet_bindPersona",
            serde_json::json!([{
                "ucaId": uca_id,
                "domain": domain,
                "chainNamespace": chain_namespace,
                "chainId": chain_id,
                "address": address,
                "keyProfile": key_profile,
                "label": label,
                "setDefault": set_default,
                "extra": extra
            }]),
        )
    }

    pub fn wallet_unbind_persona(
        &mut self,
        domain: &str,
        chain_namespace: Option<&str>,
        chain_id: &str,
        address: &str,
    ) -> Result<Value> {
        self.call(
            "wallet_unbindPersona",
            serde_json::json!([{
                "domain": domain,
                "chainNamespace": chain_namespace,
                "chainId": chain_id,
                "address": address
            }]),
        )
    }

    pub fn wallet_set_default_persona(
        &mut self,
        domain: &str,
        chain_namespace: Option<&str>,
        chain_id: &str,
        address: &str,
    ) -> Result<Value> {
        self.call(
            "wallet_setDefaultPersona",
            serde_json::json!([{
                "domain": domain,
                "chainNamespace": chain_namespace,
                "chainId": chain_id,
                "address": address
            }]),
        )
    }

    pub fn wallet_get_persona(
        &mut self,
        domain: &str,
        chain_namespace: Option<&str>,
        chain_id: &str,
        address: &str,
    ) -> Result<Value> {
        self.call(
            "wallet_getPersona",
            serde_json::json!([{
                "domain": domain,
                "chainNamespace": chain_namespace,
                "chainId": chain_id,
                "address": address
            }]),
        )
    }

    pub fn wallet_list_personas(
        &mut self,
        uca_id: Option<&str>,
        domain: Option<&str>,
        chain_namespace: Option<&str>,
        chain_id: Option<&str>,
    ) -> Result<Value> {
        self.call(
            "wallet_listPersonas",
            serde_json::json!([{
                "ucaId": uca_id,
                "domain": domain,
                "chainNamespace": chain_namespace,
                "chainId": chain_id
            }]),
        )
    }

    pub fn wallet_resolve_uca_by_persona(
        &mut self,
        domain: &str,
        chain_namespace: Option<&str>,
        chain_id: &str,
        address: &str,
    ) -> Result<Value> {
        self.call(
            "wallet_resolveUcaByPersona",
            serde_json::json!([{
                "domain": domain,
                "chainNamespace": chain_namespace,
                "chainId": chain_id,
                "address": address
            }]),
        )
    }

    // Key manager (auto + manual + encrypted store)
    pub fn wallet_generate_key(
        &mut self,
        uca_id: Option<&str>,
        domain: Option<&str>,
        chain_namespace: Option<&str>,
        chain_id: Option<&str>,
        algorithm: Option<&str>,
        key_profile: Option<&str>,
        label: Option<&str>,
        set_default: Option<bool>,
        tags: Option<&[String]>,
        storage_mode: Option<&str>,
        extra: Option<&Value>,
    ) -> Result<Value> {
        self.call(
            "wallet_generateKey",
            serde_json::json!([{
                "ucaId": uca_id,
                "domain": domain,
                "chainNamespace": chain_namespace,
                "chainId": chain_id,
                "algorithm": algorithm,
                "keyProfile": key_profile,
                "label": label,
                "setDefault": set_default,
                "tags": tags,
                "storageMode": storage_mode,
                "extra": extra
            }]),
        )
    }

    pub fn wallet_import_key(
        &mut self,
        uca_id: Option<&str>,
        domain: Option<&str>,
        chain_namespace: Option<&str>,
        chain_id: Option<&str>,
        algorithm: Option<&str>,
        key_profile: Option<&str>,
        label: Option<&str>,
        set_default: Option<bool>,
        tags: Option<&[String]>,
        storage_mode: Option<&str>,
        secret_material: &str,
        secret_encoding: Option<&str>,
        public_hint: Option<&str>,
        address_hint: Option<&str>,
        extra: Option<&Value>,
    ) -> Result<Value> {
        self.call(
            "wallet_importKey",
            serde_json::json!([{
                "ucaId": uca_id,
                "domain": domain,
                "chainNamespace": chain_namespace,
                "chainId": chain_id,
                "algorithm": algorithm,
                "keyProfile": key_profile,
                "label": label,
                "setDefault": set_default,
                "tags": tags,
                "storageMode": storage_mode,
                "secretMaterial": secret_material,
                "secretEncoding": secret_encoding,
                "publicHint": public_hint,
                "addressHint": address_hint,
                "extra": extra
            }]),
        )
    }

    pub fn wallet_list_keys(
        &mut self,
        uca_id: Option<&str>,
        domain: Option<&str>,
        chain_namespace: Option<&str>,
        chain_id: Option<&str>,
        algorithm: Option<&str>,
    ) -> Result<Value> {
        self.call(
            "wallet_listKeys",
            serde_json::json!([{
                "ucaId": uca_id,
                "domain": domain,
                "chainNamespace": chain_namespace,
                "chainId": chain_id,
                "algorithm": algorithm
            }]),
        )
    }

    pub fn wallet_get_key_meta(&mut self, key_id: &str) -> Result<Value> {
        self.call(
            "wallet_getKeyMeta",
            serde_json::json!([{ "keyId": key_id }]),
        )
    }

    pub fn wallet_set_default_key(&mut self, key_id: &str) -> Result<Value> {
        self.call(
            "wallet_setDefaultKey",
            serde_json::json!([{ "keyId": key_id }]),
        )
    }

    pub fn wallet_delete_key(&mut self, key_id: &str) -> Result<Value> {
        self.call("wallet_deleteKey", serde_json::json!([{ "keyId": key_id }]))
    }

    pub fn wallet_rotate_key(
        &mut self,
        key_id: &str,
        keep_old: Option<bool>,
        new_label: Option<&str>,
        set_default: Option<bool>,
    ) -> Result<Value> {
        self.call(
            "wallet_rotateKey",
            serde_json::json!([{
                "keyId": key_id,
                "keepOld": keep_old,
                "newLabel": new_label,
                "setDefault": set_default
            }]),
        )
    }

    pub fn wallet_export_key_backup(&mut self, key_id: &str) -> Result<Value> {
        self.call(
            "wallet_exportKeyBackup",
            serde_json::json!([{ "keyId": key_id }]),
        )
    }

    pub fn wallet_import_key_backup(
        &mut self,
        backup: &Value,
        set_default: Option<bool>,
        label_override: Option<&str>,
    ) -> Result<Value> {
        self.call(
            "wallet_importKeyBackup",
            serde_json::json!([{
                "backup": backup,
                "setDefault": set_default,
                "labelOverride": label_override
            }]),
        )
    }

    // Unified user identity (optional KYC, not mandatory)
    pub fn user_register(
        &mut self,
        uca_id: Option<&str>,
        username: Option<&str>,
        display_name: Option<&str>,
        email: Option<&str>,
        phone: Option<&str>,
        password: &str,
        locale: Option<&str>,
        kyc_mode: Option<&str>,
    ) -> Result<Value> {
        if let Some(local) = self.local_security.as_mut() {
            let mode = match kyc_mode.unwrap_or("none").to_ascii_lowercase().as_str() {
                "none" => KycMode::None,
                "basic" => KycMode::Basic,
                "enhanced" => KycMode::Enhanced,
                other => bail!("unsupported kyc mode: {}", other),
            };
            let profile = local.register_user(RegisterUserRequest {
                uca_id: uca_id.map(ToOwned::to_owned),
                username: username.map(ToOwned::to_owned),
                display_name: display_name.map(ToOwned::to_owned),
                email: email.map(ToOwned::to_owned),
                phone: phone.map(ToOwned::to_owned),
                password: password.to_string(),
                locale: locale.map(ToOwned::to_owned),
                kyc_mode: mode,
            })?;
            return Ok(serde_json::json!({
                "userId": profile.user_id,
                "ucaId": profile.uca_id,
            }));
        }
        self.call(
            "wallet_userRegister",
            serde_json::json!([{
                "ucaId": uca_id,
                "username": username,
                "displayName": display_name,
                "email": email,
                "phone": phone,
                "password": password,
                "locale": locale,
                "kycMode": kyc_mode
            }]),
        )
    }

    pub fn user_get_profile(
        &mut self,
        user_id: Option<&str>,
        uca_id: Option<&str>,
    ) -> Result<Value> {
        if let Some(local) = self.local_security.as_ref() {
            let profile = if let Some(uid) = user_id {
                local.get_profile(uid)
            } else if let Some(uca) = uca_id {
                local.get_profile_by_uca(uca)
            } else {
                None
            }
            .ok_or_else(|| anyhow::anyhow!("user not found"))?;
            return Ok(serde_json::to_value(profile)?);
        }
        self.call(
            "wallet_userGetProfile",
            serde_json::json!([{
                "userId": user_id,
                "ucaId": uca_id
            }]),
        )
    }

    pub fn user_update_profile(
        &mut self,
        user_id: &str,
        display_name: Option<&str>,
        email: Option<&str>,
        phone: Option<&str>,
        avatar_url: Option<&str>,
        locale: Option<&str>,
    ) -> Result<Value> {
        if let Some(local) = self.local_security.as_mut() {
            let profile = local.update_profile(UpdateUserProfileRequest {
                user_id: user_id.to_string(),
                display_name: display_name.map(ToOwned::to_owned),
                email: email.map(ToOwned::to_owned),
                phone: phone.map(ToOwned::to_owned),
                avatar_url: avatar_url.map(ToOwned::to_owned),
                locale: locale.map(ToOwned::to_owned),
            })?;
            return Ok(serde_json::to_value(profile)?);
        }
        self.call(
            "wallet_userUpdateProfile",
            serde_json::json!([{
                "userId": user_id,
                "displayName": display_name,
                "email": email,
                "phone": phone,
                "avatarUrl": avatar_url,
                "locale": locale
            }]),
        )
    }

    pub fn user_set_kyc_preference(
        &mut self,
        user_id: &str,
        kyc_mode: &str,
        consent: Option<bool>,
    ) -> Result<Value> {
        if let Some(local) = self.local_security.as_mut() {
            let mode = match kyc_mode.to_ascii_lowercase().as_str() {
                "none" => KycMode::None,
                "basic" => KycMode::Basic,
                "enhanced" => KycMode::Enhanced,
                other => bail!("unsupported kyc mode: {}", other),
            };
            let profile = local.set_kyc_preference(user_id, mode)?;
            return Ok(serde_json::json!({
                "updated": true,
                "kycMode": match profile.kyc_mode {
                    KycMode::None => "none",
                    KycMode::Basic => "basic",
                    KycMode::Enhanced => "enhanced",
                },
                "consent": consent,
            }));
        }
        self.call(
            "wallet_userSetKycPreference",
            serde_json::json!([{
                "userId": user_id,
                "kycMode": kyc_mode,
                "consent": consent
            }]),
        )
    }

    pub fn user_change_password(
        &mut self,
        user_id: &str,
        old_password: &str,
        new_password: &str,
        reencrypt_local_data: Option<bool>,
    ) -> Result<Value> {
        if let Some(local) = self.local_security.as_mut() {
            local.change_password(ChangePasswordRequest {
                user_id: user_id.to_string(),
                old_password: old_password.to_string(),
                new_password: new_password.to_string(),
                reencrypt_local_data: reencrypt_local_data.unwrap_or(true),
            })?;
            return Ok(serde_json::json!({ "updated": true }));
        }
        self.call(
            "wallet_userChangePassword",
            serde_json::json!([{
                "userId": user_id,
                "oldPassword": old_password,
                "newPassword": new_password,
                "reencryptLocalData": reencrypt_local_data.unwrap_or(true)
            }]),
        )
    }

    // Local data privacy protection (AEAD / privacy commitment / ZK optional)
    pub fn sdk_get_local_data_protection_policy(&mut self, user_id: Option<&str>) -> Result<Value> {
        if let Some(local) = self.local_security.as_ref() {
            let uid =
                user_id.ok_or_else(|| anyhow::anyhow!("user_id is required in local mode"))?;
            let policy = local.get_policy(uid)?;
            return Ok(serde_json::to_value(policy)?);
        }
        self.call(
            "sdk_getLocalDataProtectionPolicy",
            serde_json::json!([{ "userId": user_id }]),
        )
    }

    pub fn sdk_set_local_data_protection_policy(
        &mut self,
        user_id: Option<&str>,
        policy: &Value,
    ) -> Result<Value> {
        if let Some(local) = self.local_security.as_mut() {
            let uid =
                user_id.ok_or_else(|| anyhow::anyhow!("user_id is required in local mode"))?;
            let parsed: LocalDataProtectionPolicy = serde_json::from_value(policy.clone())
                .context("invalid local data protection policy")?;
            local.set_policy(uid, parsed)?;
            return Ok(serde_json::json!({ "updated": true }));
        }
        self.call(
            "sdk_setLocalDataProtectionPolicy",
            serde_json::json!([{ "userId": user_id, "policy": policy }]),
        )
    }

    pub fn sdk_protect_local_data(
        &mut self,
        user_id: Option<&str>,
        data_id: &str,
        plain_text: &str,
        policy_override: Option<&Value>,
    ) -> Result<Value> {
        self.call(
            "sdk_protectLocalData",
            serde_json::json!([{
                "userId": user_id,
                "dataId": data_id,
                "plainText": plain_text,
                "policyOverride": policy_override
            }]),
        )
    }

    pub fn sdk_recover_local_data(
        &mut self,
        user_id: Option<&str>,
        data_id: &str,
        cipher_text: &str,
        nonce: &str,
        tag: Option<&str>,
    ) -> Result<Value> {
        self.call(
            "sdk_recoverLocalData",
            serde_json::json!([{
                "userId": user_id,
                "dataId": data_id,
                "cipherText": cipher_text,
                "nonce": nonce,
                "tag": tag
            }]),
        )
    }

    pub fn sdk_get_local_data_seal(
        &mut self,
        user_id: Option<&str>,
        data_id: &str,
    ) -> Result<Value> {
        if let Some(local) = self.local_security.as_ref() {
            let uid =
                user_id.ok_or_else(|| anyhow::anyhow!("user_id is required in local mode"))?;
            let seal = local.get_local_data_seal(uid, data_id)?;
            return Ok(serde_json::to_value(seal)?);
        }
        self.call(
            "sdk_getLocalDataSeal",
            serde_json::json!([{ "userId": user_id, "dataId": data_id }]),
        )
    }

    pub fn sdk_generate_local_data_zk_proof(
        &mut self,
        user_id: Option<&str>,
        data_id: &str,
        challenge: &str,
        proof_type: Option<&str>,
    ) -> Result<Value> {
        if let Some(local) = self.local_security.as_ref() {
            let uid =
                user_id.ok_or_else(|| anyhow::anyhow!("user_id is required in local mode"))?;
            let bundle = local.generate_local_data_zk_proof(GenerateZkProofRequest {
                user_id: uid.to_string(),
                data_id: data_id.to_string(),
                challenge: challenge.to_string(),
                proof_type: proof_type.map(ToOwned::to_owned),
            })?;
            return Ok(serde_json::to_value(bundle)?);
        }
        self.call(
            "sdk_generateLocalDataZkProof",
            serde_json::json!([{
                "userId": user_id,
                "dataId": data_id,
                "challenge": challenge,
                "proofType": proof_type
            }]),
        )
    }

    pub fn sdk_verify_local_data_zk_proof(
        &mut self,
        data_id: &str,
        challenge: &str,
        proof_bundle: &Value,
    ) -> Result<Value> {
        self.call(
            "sdk_verifyLocalDataZkProof",
            serde_json::json!([{
                "dataId": data_id,
                "challenge": challenge,
                "proofBundle": proof_bundle
            }]),
        )
    }

    pub fn sdk_protect_local_data_offline(
        &mut self,
        user_id: &str,
        password: &str,
        data_id: &str,
        plain_text: &str,
        policy_override: Option<LocalDataProtectionPolicy>,
    ) -> Result<Value> {
        let local = self
            .local_security
            .as_mut()
            .ok_or_else(|| anyhow::anyhow!("local security manager is not configured"))?;
        let out = local.protect_local_data(ProtectLocalDataRequest {
            user_id: user_id.to_string(),
            password: password.to_string(),
            data_id: data_id.to_string(),
            plain_text: plain_text.to_string(),
            policy_override,
        })?;
        Ok(serde_json::to_value(out)?)
    }

    pub fn sdk_recover_local_data_offline(
        &mut self,
        user_id: &str,
        password: &str,
        data_id: &str,
    ) -> Result<Value> {
        let local = self
            .local_security
            .as_ref()
            .ok_or_else(|| anyhow::anyhow!("local security manager is not configured"))?;
        let out = local.recover_local_data(RecoverLocalDataRequest {
            user_id: user_id.to_string(),
            password: password.to_string(),
            data_id: data_id.to_string(),
        })?;
        Ok(serde_json::to_value(out)?)
    }

    pub fn sdk_verify_local_data_zk_proof_offline(
        &mut self,
        user_id: &str,
        data_id: &str,
        challenge: &str,
        proof_bundle: &Value,
    ) -> Result<Value> {
        let local = self
            .local_security
            .as_ref()
            .ok_or_else(|| anyhow::anyhow!("local security manager is not configured"))?;
        let bundle: ZkProofBundle =
            serde_json::from_value(proof_bundle.clone()).context("invalid proof bundle json")?;
        let ok = local.verify_local_data_zk_proof(VerifyZkProofRequest {
            user_id: user_id.to_string(),
            data_id: data_id.to_string(),
            challenge: challenge.to_string(),
            proof_bundle: bundle,
        })?;
        Ok(serde_json::json!({ "valid": ok }))
    }
}
