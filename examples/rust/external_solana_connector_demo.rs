use anyhow::Result;
use novovm_wallet_sdk_rust::{ExternalSolanaRpcConnector, SolanaUnsignedTransferInput};

fn main() -> Result<()> {
    let endpoint = std::env::var("NOVOVM_EXTERNAL_SOLANA_RPC")
        .unwrap_or_else(|_| "http://127.0.0.1:8899".to_string());
    let mut connector = ExternalSolanaRpcConnector::new(endpoint);
    connector.set_commitment("confirmed");

    let version = connector.get_version()?;
    let slot = connector.get_slot()?;
    println!("version={} slot={}", version, slot);

    let owner = std::env::var("NOVOVM_EXTERNAL_SOLANA_OWNER")
        .unwrap_or_else(|_| "11111111111111111111111111111111".to_string());
    let balance = connector.get_balance(&owner)?;
    println!("balance_lamports={}", balance);

    let fee = connector.get_fee_suggestion()?;
    println!("fee_suggestion={:?}", fee);

    let unsigned = connector.build_unsigned_transfer(SolanaUnsignedTransferInput {
        from_pubkey: owner.clone(),
        to_pubkey: owner,
        lamports: "1".to_string(),
        recent_blockhash: None,
        fee_payer: None,
    })?;
    println!("unsigned_transfer={:?}", unsigned);

    // broadcast/get status need a real signed base64 transaction.
    // let submit = connector.broadcast_signed_tx("BASE64_SIGNED_TX")?;
    // let status = connector.get_tx_status(&submit.signature)?;
    // println!("{:?}", status);

    Ok(())
}
