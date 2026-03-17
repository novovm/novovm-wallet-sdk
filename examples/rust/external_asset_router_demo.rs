use anyhow::Result;
use novovm_wallet_sdk_rust::{
    ExternalAssetRouter, ExternalBalanceInput, ExternalBtcRpcConnector, ExternalConnectorKind,
    ExternalEvmRpcConnector, ExternalSolanaRpcConnector, ExternalUnsignedTransferInput,
};

fn main() -> Result<()> {
    let evm = ExternalEvmRpcConnector::new(
        std::env::var("NOVOVM_EXTERNAL_EVM_RPC")
            .unwrap_or_else(|_| "http://127.0.0.1:8545".to_string()),
    );

    let btc_endpoint = std::env::var("NOVOVM_EXTERNAL_BTC_RPC")
        .unwrap_or_else(|_| "http://127.0.0.1:8332".to_string());
    let btc = if let (Ok(user), Ok(pass)) = (
        std::env::var("NOVOVM_EXTERNAL_BTC_RPC_USER"),
        std::env::var("NOVOVM_EXTERNAL_BTC_RPC_PASS"),
    ) {
        ExternalBtcRpcConnector::new_with_basic_auth(btc_endpoint, &user, &pass)
    } else {
        ExternalBtcRpcConnector::new(btc_endpoint)
    };

    let solana = ExternalSolanaRpcConnector::new(
        std::env::var("NOVOVM_EXTERNAL_SOLANA_RPC")
            .unwrap_or_else(|_| "http://127.0.0.1:8899".to_string()),
    );

    let mut router = ExternalAssetRouter::new()
        .with_evm(evm)
        .with_btc(btc)
        .with_solana(solana);

    let evm_owner = std::env::var("NOVOVM_EXTERNAL_EVM_OWNER")
        .unwrap_or_else(|_| "0x0000000000000000000000000000000000000000".to_string());
    let evm_balance = router.get_balance(ExternalBalanceInput {
        connector: ExternalConnectorKind::Evm,
        chain: "1".to_string(),
        asset_id: "ETH".to_string(),
        owner: evm_owner,
    })?;
    println!("evm_balance={:?}", evm_balance);

    let btc_address = std::env::var("NOVOVM_EXTERNAL_BTC_ADDRESS")
        .unwrap_or_else(|_| "bc1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqwly6gy".to_string());
    let btc_unsigned = router.build_unsigned_transfer(ExternalUnsignedTransferInput {
        connector: ExternalConnectorKind::Btc,
        chain: "bitcoin-mainnet".to_string(),
        asset_id: "BTC".to_string(),
        from: btc_address.clone(),
        to: btc_address,
        amount: "546".to_string(),
    })?;
    println!("btc_unsigned={:?}", btc_unsigned);

    let sol_owner = std::env::var("NOVOVM_EXTERNAL_SOLANA_OWNER")
        .unwrap_or_else(|_| "11111111111111111111111111111111".to_string());
    let sol_unsigned = router.build_unsigned_transfer(ExternalUnsignedTransferInput {
        connector: ExternalConnectorKind::Solana,
        chain: "solana-mainnet-beta".to_string(),
        asset_id: "SOL".to_string(),
        from: sol_owner.clone(),
        to: sol_owner,
        amount: "1".to_string(),
    })?;
    println!("sol_unsigned={:?}", sol_unsigned);

    Ok(())
}
