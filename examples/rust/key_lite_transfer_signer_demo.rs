use anyhow::Result;
use novovm_key_sdk_lite_rust::{SignIntentV1, SignResultV1, StatelessLiteSigner};
use novovm_wallet_sdk_rust::{WalletSdkClient, WalletTransferInput};

fn main() -> Result<()> {
    let endpoint = std::env::var("NOVOVM_WALLET_RPC")
        .unwrap_or_else(|_| "http://127.0.0.1:9899".to_string());
    let mut client = WalletSdkClient::new(endpoint);

    let lite_signer = StatelessLiteSigner::new(|intent: &SignIntentV1| {
        Ok(SignResultV1 {
            version: "1".to_string(),
            intent_id: intent.intent_id.clone(),
            algorithm: "secp256k1".to_string(),
            signature: format!("demo_sig_for_{}", intent.intent_id),
            pubkey_hint: Some("demo_pubkey".to_string()),
            device_id: Some("demo_key_lite".to_string()),
            attestation: None,
            signed_at_ms: now_ms(),
        })
    });

    let transfer = WalletTransferInput {
        domain: "novovm_mainnet".to_string(),
        chain: "novovm".to_string(),
        standard: "native".to_string(),
        asset_id: "NOVO".to_string(),
        from: "novovm_sender_demo".to_string(),
        to: "novovm_receiver_demo".to_string(),
        amount: "1".to_string(),
        memo: Some("key-lite-rust-demo".to_string()),
    };

    let out = client.wallet_transfer_with_key_lite_signer_and_status(
        transfer,
        false,
        1200,
        30,
        &lite_signer,
        60_000,
        |e| {
            println!(
                "[progress] stage={} percent={} method={:?}",
                e.stage, e.percent, e.method
            );
        },
        |s| {
            println!(
                "[status] tx_hash={} canonical={:?} raw={}",
                s.tx_hash, s.canonical_status, s.raw_status
            );
        },
    )?;

    println!(
        "submit_summary=({:?}, {})",
        out.submit_status_summary.canonical_status, out.submit_status_summary.status_label
    );
    println!("signed_payload_preview={}", out.signed_payload);
    Ok(())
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

