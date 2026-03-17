use anyhow::Result;
use novovm_wallet_sdk_rust::local_security::LocalSecurityManager;
use novovm_wallet_sdk_rust::WalletSdkClient;

fn main() -> Result<()> {
    let mut client = WalletSdkClient::new("http://127.0.0.1:0");
    client.set_local_security_manager(Some(LocalSecurityManager::new()));

    let reg = client.user_register(
        None,
        Some("alice"),
        Some("Alice"),
        Some("alice@example.invalid"),
        None,
        "Alice#2026",
        Some("zh-CN"),
        Some("none"),
    )?;
    let user_id = reg
        .get("userId")
        .and_then(|x| x.as_str())
        .unwrap_or_default()
        .to_string();

    client.user_update_profile(
        &user_id,
        None,
        Some("alice2@example.invalid"),
        None,
        None,
        Some("zh-CN"),
    )?;

    let _policy = client.sdk_get_local_data_protection_policy(Some(&user_id))?;
    client.sdk_protect_local_data_offline(
        &user_id,
        "Alice#2026",
        "profile_note",
        "wallet sdk local-only secret",
        None,
    )?;
    let recovered =
        client.sdk_recover_local_data_offline(&user_id, "Alice#2026", "profile_note")?;
    let proof = client.sdk_generate_local_data_zk_proof(
        Some(&user_id),
        "profile_note",
        "demo-challenge-2026",
        Some("bulletproof"),
    )?;
    let verified = client.sdk_verify_local_data_zk_proof_offline(
        &user_id,
        "profile_note",
        "demo-challenge-2026",
        &proof,
    )?;

    println!(
        "{}",
        serde_json::json!({
            "userId": user_id,
            "recovered": recovered,
            "verified": verified
        })
    );
    Ok(())
}
