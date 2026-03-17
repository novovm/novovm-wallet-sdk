use anyhow::Result;
use base64::engine::general_purpose::STANDARD as BASE64_STANDARD;
use base64::Engine as _;
use novovm_wallet_sdk_rust::update_engine::{
    execute_prepared_update_plan, OfflineUpdateApplier, PreparedOfflineUpdatePlan,
    PreparedPackageUpdate,
};
use serde_json::Value;

#[derive(Default)]
struct DemoApplier {
    active: String,
}

impl OfflineUpdateApplier for DemoApplier {
    fn capture_snapshot(&mut self) -> Result<Value> {
        Ok(serde_json::json!({ "active": self.active }))
    }

    fn activate_package(&mut self, pkg: &PreparedPackageUpdate, _artifact_bytes: &[u8]) -> Result<()> {
        self.active = format!("{}@{}", pkg.name, pkg.to_version);
        Ok(())
    }

    fn rollback_to_snapshot(&mut self, snapshot: &Value) -> Result<()> {
        self.active = snapshot
            .get("active")
            .and_then(|x| x.as_str())
            .unwrap_or_default()
            .to_string();
        Ok(())
    }
}

fn main() -> Result<()> {
    let mut applier = DemoApplier {
        active: "wallet-sdk-ts@1.0.0".to_string(),
    };
    let plan = PreparedOfflineUpdatePlan {
        schema_version: "1".to_string(),
        channel: "stable".to_string(),
        prepared_at_unix_ms: 0,
        rollback_previous_manifest_url: None,
        warnings: Vec::new(),
        packages: vec![PreparedPackageUpdate {
            name: "wallet-sdk-ts".to_string(),
            from_version: Some("1.0.0".to_string()),
            to_version: "0.1.1".to_string(),
            semver_level: "patch".to_string(),
            platform: "win-x64".to_string(),
            artifact_key: "wallet-sdk-ts@0.1.1@win-x64".to_string(),
            artifact_sha256: String::new(),
            artifact_size_bytes: 0,
            artifact_payload_b64: BASE64_STANDARD.encode("demo-artifact"),
        }],
    };

    let out = execute_prepared_update_plan(&mut applier, &plan)?;
    println!("{}", serde_json::to_string_pretty(&out)?);
    Ok(())
}

