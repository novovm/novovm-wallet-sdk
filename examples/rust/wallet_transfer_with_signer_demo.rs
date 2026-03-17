use anyhow::Result;
use novovm_wallet_sdk_rust::{
    TransferSignRequest, TransferSignResult, WalletSdkClient, WalletTransferInput,
};

fn main() -> Result<()> {
    let endpoint = std::env::var("NOVOVM_WALLET_RPC")
        .unwrap_or_else(|_| "http://127.0.0.1:9899".to_string());
    let mut client = WalletSdkClient::new(endpoint);

    let transfer = WalletTransferInput {
        domain: "novovm_mainnet".to_string(),
        chain: "novovm".to_string(),
        standard: "native".to_string(),
        asset_id: "NOVO".to_string(),
        from: "novovm_sender_demo".to_string(),
        to: "novovm_receiver_demo".to_string(),
        amount: "1".to_string(),
        memo: Some("sdk-rust-demo".to_string()),
    };

    let out = client.wallet_transfer_with_signer_and_status(
        transfer,
        false,
        1200,
        30,
        local_demo_signer,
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

fn local_demo_signer(req: &TransferSignRequest) -> Result<TransferSignResult> {
    // Demo signer only for SDK integration flow; replace with real key/hardware signer.
    Ok(TransferSignResult {
        signed_payload: format!(
            "demo_signed::domain={}::chain={}::payload={}",
            req.domain, req.chain, req.unsigned_payload
        ),
        signer_mode: Some("local".to_string()),
        signature: Some("demo_signature".to_string()),
        sign_meta: None,
    })
}

