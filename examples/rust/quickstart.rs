use anyhow::Result;
use novovm_wallet_sdk_rust::local_security::{
    ChangePasswordRequest, KycMode, LocalSecurityManager, ProtectLocalDataRequest,
    RecoverLocalDataRequest, RegisterUserRequest,
};
use novovm_wallet_sdk_rust::WalletSdkClient;
use std::env;

fn main() -> Result<()> {
    let mut client = WalletSdkClient::new("http://127.0.0.1:9899");

    let surface = client.get_surface_map()?;
    println!("surface={}", surface);

    let domain = client.get_method_domain("eth_getBalance")?;
    println!("domain(eth_getBalance)={}", domain);

    let chain_id = client.eth_chain_id()?;
    println!("eth_chainId={}", chain_id);

    // Local security flow (offline): register -> protect -> change password -> recover
    let mut sec = LocalSecurityManager::new();
    let user = sec.register_user(RegisterUserRequest {
        uca_id: Some("uca_demo".to_string()),
        username: Some("alice".to_string()),
        display_name: Some("Alice".to_string()),
        email: None,
        phone: None,
        password: "Password_123".to_string(),
        locale: Some("zh-CN".to_string()),
        kyc_mode: KycMode::None,
    })?;
    let user_id = user.user_id.clone();
    sec.protect_local_data(ProtectLocalDataRequest {
        user_id: user_id.clone(),
        password: "Password_123".to_string(),
        data_id: "wallet_seed".to_string(),
        plain_text: "seed-words-or-secret".to_string(),
        policy_override: None,
    })?;
    sec.change_password(ChangePasswordRequest {
        user_id: user_id.clone(),
        old_password: "Password_123".to_string(),
        new_password: "Password_456".to_string(),
        reencrypt_local_data: true,
    })?;
    let recovered = sec.recover_local_data(RecoverLocalDataRequest {
        user_id: user_id.clone(),
        password: "Password_456".to_string(),
        data_id: "wallet_seed".to_string(),
    })?;
    println!("local_recovered={}", recovered.plain_text);

    // Snapshot persistence (file)
    let snapshot_path = env::temp_dir().join("novovm_wallet_local_security_demo.json");
    sec.save_to_file(&snapshot_path)?;
    let sec2 = LocalSecurityManager::load_from_file(&snapshot_path)?;
    let recovered2 = sec2.recover_local_data(RecoverLocalDataRequest {
        user_id,
        password: "Password_456".to_string(),
        data_id: "wallet_seed".to_string(),
    })?;
    println!("snapshot_file={}", snapshot_path.display());
    println!("local_recovered_after_reload={}", recovered2.plain_text);

    Ok(())
}
