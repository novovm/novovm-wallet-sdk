use anyhow::Result;
use novovm_wallet_sdk_rust::{EvmUnsignedTransferInput, ExternalEvmRpcConnector};

fn main() -> Result<()> {
    let endpoint = std::env::var("NOVOVM_EXTERNAL_EVM_RPC")
        .unwrap_or_else(|_| "http://127.0.0.1:8545".to_string());
    let mut connector = ExternalEvmRpcConnector::new(endpoint);

    let chain_id = connector.eth_chain_id()?;
    println!("chain_id={}", chain_id);

    let owner = std::env::var("NOVOVM_EXTERNAL_EVM_OWNER")
        .unwrap_or_else(|_| "0x0000000000000000000000000000000000000000".to_string());
    let balance = connector.get_balance(&owner, Some("latest"))?;
    println!("balance={}", balance);

    let unsigned = connector.build_unsigned_transfer(EvmUnsignedTransferInput {
        from: Some(owner),
        to: "0x0000000000000000000000000000000000000001".to_string(),
        amount_wei: "0x0".to_string(),
        nonce: None,
        chain_id: None,
        gas_limit: None,
        max_fee_per_gas: None,
        max_priority_fee_per_gas: None,
    })?;
    println!("unsigned_transfer={:?}", unsigned);

    // broadcast/get status require a real signed raw tx
    // let submit = connector.broadcast_signed_tx("0x...")?;
    // let status = connector.get_tx_status(&submit.tx_hash)?;
    // println!("{:?}", status);

    Ok(())
}

