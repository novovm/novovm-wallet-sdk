use anyhow::Result;
use novovm_wallet_sdk_rust::{
    ExternalAssetRouter, ExternalBtcRpcConnector, ExternalEvmRpcConnector, ExternalSolanaRpcConnector,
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
    let evm_balance = router.wallet_ext_get_balance("evm", "1", "ETH", &evm_owner)?;
    println!("evm_balance={:?}", evm_balance);

    let sol_owner = std::env::var("NOVOVM_EXTERNAL_SOLANA_OWNER")
        .unwrap_or_else(|_| "11111111111111111111111111111111".to_string());
    let sol_unsigned = router.wallet_ext_build_unsigned_transfer(
        "solana",
        "solana-mainnet-beta",
        "SOL",
        &sol_owner,
        &sol_owner,
        "1",
    )?;
    println!("sol_unsigned={:?}", sol_unsigned);

    Ok(())
}
