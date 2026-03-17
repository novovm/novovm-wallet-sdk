use anyhow::{Context, Result};
use novovm_key_sdk_lite_rust::{
    encode_sign_result_frames, QrFramesBridge, SignResultV1, SignShardFrameV1, UsbSessionBridge,
    UsbSessionReplyV1, UsbSessionRequestV1,
};
use novovm_wallet_sdk_rust::{WalletSdkClient, WalletTransferInput};
use std::collections::VecDeque;
use std::sync::{Arc, Mutex};

fn main() -> Result<()> {
    let endpoint = std::env::var("NOVOVM_WALLET_RPC")
        .unwrap_or_else(|_| "http://127.0.0.1:9899".to_string());
    let mut client = WalletSdkClient::new(endpoint);
    let transfer = demo_transfer();

    // A-mode bridge direct call
    let qr_bridge = MockQrBridge::new();
    let out_a = client.wallet_transfer_with_airgap_qr_bridge_and_status(
        transfer.clone(),
        false,
        1200,
        30,
        &qr_bridge,
        96,
        10_000,
        60_000,
        |e| println!("[A-progress] stage={} percent={}", e.stage, e.percent),
        |s| println!("[A-status] canonical={:?} raw={}", s.canonical_status, s.raw_status),
    )?;
    println!("A-submit-status={}", out_a.submit_status_summary.status_label);

    // B-mode bridge direct call
    let usb_bridge = MockUsbBridge {};
    let out_b = client.wallet_transfer_with_usb_session_bridge_and_status(
        transfer,
        false,
        1200,
        30,
        &usb_bridge,
        10_000,
        60_000,
        |e| println!("[B-progress] stage={} percent={}", e.stage, e.percent),
        |s| println!("[B-status] canonical={:?} raw={}", s.canonical_status, s.raw_status),
    )?;
    println!("B-submit-status={}", out_b.submit_status_summary.status_label);
    Ok(())
}

#[derive(Clone)]
struct MockQrBridge {
    queue: Arc<Mutex<VecDeque<String>>>,
}

impl MockQrBridge {
    fn new() -> Self {
        Self {
            queue: Arc::new(Mutex::new(VecDeque::new())),
        }
    }
}

impl QrFramesBridge for MockQrBridge {
    fn show_request_frames(&self, frames: &[String]) -> Result<()> {
        let first = frames.first().context("missing request frame")?;
        let parsed: SignShardFrameV1 =
            serde_json::from_str(first).context("decode first request frame failed")?;
        let signed = SignResultV1 {
            version: "1".to_string(),
            intent_id: parsed.intent_id.clone(),
            algorithm: "secp256k1".to_string(),
            signature: "demo_wallet_qr_signature".to_string(),
            pubkey_hint: Some("demo_pubkey".to_string()),
            device_id: Some("demo_qr_key".to_string()),
            attestation: None,
            signed_at_ms: now_ms(),
        };
        let reply_frames = encode_sign_result_frames(&signed, &parsed.session_id, 96)?;
        let mut q = self
            .queue
            .lock()
            .map_err(|_| anyhow::anyhow!("poisoned qr queue"))?;
        q.extend(reply_frames);
        Ok(())
    }

    fn poll_response_frames(&self, _timeout_ms: u64) -> Result<Vec<String>> {
        let mut q = self
            .queue
            .lock()
            .map_err(|_| anyhow::anyhow!("poisoned qr queue"))?;
        let mut out = Vec::new();
        while let Some(x) = q.pop_front() {
            out.push(x);
        }
        if out.is_empty() {
            anyhow::bail!("empty qr response");
        }
        Ok(out)
    }
}

struct MockUsbBridge {}

impl UsbSessionBridge for MockUsbBridge {
    fn exchange_packet(&self, request_packet: &str, _timeout_ms: u64) -> Result<String> {
        let req: UsbSessionRequestV1 =
            serde_json::from_str(request_packet).context("decode usb request failed")?;
        let reply = UsbSessionReplyV1 {
            version: "1".to_string(),
            session_id: req.session_id,
            intent_id: req.intent_id.clone(),
            challenge_echo: req.challenge,
            sign_result: SignResultV1 {
                version: "1".to_string(),
                intent_id: req.intent_id,
                algorithm: "secp256k1".to_string(),
                signature: "demo_wallet_usb_signature".to_string(),
                pubkey_hint: Some("demo_pubkey".to_string()),
                device_id: Some("demo_usb_key".to_string()),
                attestation: None,
                signed_at_ms: now_ms(),
            },
        };
        serde_json::to_string(&reply).context("encode usb reply failed")
    }
}

fn demo_transfer() -> WalletTransferInput {
    WalletTransferInput {
        domain: "novovm_mainnet".to_string(),
        chain: "novovm".to_string(),
        standard: "native".to_string(),
        asset_id: "NOVO".to_string(),
        from: "novovm_sender_demo".to_string(),
        to: "novovm_receiver_demo".to_string(),
        amount: "1".to_string(),
        memo: Some("device-bridge-demo".to_string()),
    }
}

fn now_ms() -> u64 {
    use std::time::{Duration, SystemTime, UNIX_EPOCH};
    u64::try_from(
        SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap_or_else(|_| Duration::from_millis(0))
            .as_millis(),
    )
    .unwrap_or(u64::MAX)
}

