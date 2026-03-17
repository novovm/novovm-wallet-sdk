use anyhow::Result;
use novovm_wallet_sdk_rust::{BtcUnsignedTransferInput, ExternalBtcRpcConnector};

fn main() -> Result<()> {
    let endpoint = std::env::var("NOVOVM_EXTERNAL_BTC_RPC")
        .unwrap_or_else(|_| "http://127.0.0.1:8332".to_string());

    let mut connector = if let (Ok(user), Ok(pass)) = (
        std::env::var("NOVOVM_EXTERNAL_BTC_RPC_USER"),
        std::env::var("NOVOVM_EXTERNAL_BTC_RPC_PASS"),
    ) {
        ExternalBtcRpcConnector::new_with_basic_auth(endpoint, &user, &pass)
    } else {
        ExternalBtcRpcConnector::new(endpoint)
    };

    let chain = connector.get_chain()?;
    let height = connector.get_block_count()?;
    println!("chain={} height={}", chain, height);

    let address = std::env::var("NOVOVM_EXTERNAL_BTC_ADDRESS")
        .unwrap_or_else(|_| "bc1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqwly6gy".to_string());
    let balance_sats = connector.get_address_balance_sats(&address)?;
    println!("balance_sats={}", balance_sats);

    let fee = connector.get_fee_suggestion(Some(2))?;
    println!("fee_suggestion={:?}", fee);

    let unsigned = connector.build_unsigned_transfer(BtcUnsignedTransferInput {
        to_address: address,
        amount_sats: "546".to_string(),
        change_address: None,
        fee_rate_sat_per_vb: None,
        locktime: None,
        lock_unspents: None,
        replaceable: None,
    })?;
    println!("unsigned_transfer={:?}", unsigned);

    // broadcast/get status need a real signed raw tx hex.
    // let submit = connector.broadcast_signed_tx("020000...")?;
    // let status = connector.get_tx_status(&submit.txid)?;
    // println!("{:?}", status);

    Ok(())
}
