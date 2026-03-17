use anyhow::Result;
use novovm_wallet_sdk_rust::{CircuitBreakerPolicy, RetryPolicy, WalletSdkClient};

fn main() -> Result<()> {
    let endpoint =
        std::env::var("NOVOVM_RPC").unwrap_or_else(|_| "http://127.0.0.1:9899".to_string());

    let mut client = WalletSdkClient::new_with_resilience(
        endpoint,
        RetryPolicy {
            max_attempts: 3,
            base_delay_ms: 200,
            max_delay_ms: 1200,
            ..RetryPolicy::default()
        },
        CircuitBreakerPolicy {
            failure_threshold: 3,
            open_ms: 5_000,
        },
    );

    match client.eth_chain_id() {
        Ok(chain_id) => println!("eth_chain_id={}", chain_id),
        Err(err) => println!("eth_chain_id failed: {}", err),
    }

    let mut bad = WalletSdkClient::new_with_resilience(
        "http://127.0.0.1:1",
        RetryPolicy {
            max_attempts: 2,
            base_delay_ms: 100,
            max_delay_ms: 300,
            ..RetryPolicy::default()
        },
        CircuitBreakerPolicy {
            failure_threshold: 2,
            open_ms: 3_000,
        },
    );
    for i in 0..4_u8 {
        match bad.eth_chain_id() {
            Ok(chain_id) => println!("attempt={} chain_id={}", i + 1, chain_id),
            Err(err) => println!("attempt={} err={}", i + 1, err),
        }
    }

    Ok(())
}
