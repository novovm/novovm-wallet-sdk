use anyhow::Result;
use novovm_wallet_sdk_rust::{
    canonical_tx_status_label, map_raw_tx_status_to_canonical, CanonicalTxStatus,
};
use serde_json::json;

fn main() -> Result<()> {
    let samples = vec![
        ("submitted", None),
        ("broadcasted", None),
        ("pending", None),
        ("onchain", None),
        ("finalized", Some(json!({ "status": "0x1", "blockNumber": "0x1234" }))),
        ("reverted", Some(json!({ "status": "0x0", "blockNumber": "0x1235" }))),
        ("", Some(json!({ "status": "success", "blockNumber": "0x1236" }))),
    ];

    for (raw, receipt) in samples {
        let canonical = map_raw_tx_status_to_canonical(
            if raw.is_empty() { None } else { Some(raw) },
            receipt.as_ref(),
        );
        print_line(raw, canonical);
    }

    Ok(())
}

fn print_line(raw_status: &str, canonical: CanonicalTxStatus) {
    println!(
        "raw_status={:<12} canonical={:<10} label={}",
        if raw_status.is_empty() {
            "(empty)"
        } else {
            raw_status
        },
        format!("{:?}", canonical).to_lowercase(),
        canonical_tx_status_label(canonical)
    );
}
