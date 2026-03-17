use anyhow::{bail, Context, Result};
use base64::engine::general_purpose::STANDARD as BASE64_STANDARD;
use base64::Engine as _;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use sha2::{Digest, Sha256};
use std::collections::{HashMap, HashSet};
use std::time::{SystemTime, UNIX_EPOCH};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UpdateManifestArtifactV1 {
    pub platform: String,
    pub url: String,
    pub sha256: String,
    pub size_bytes: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct UpdateManifestCompatV1 {
    pub abi: Option<String>,
    pub requires: Option<Vec<String>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UpdateManifestPackageV1 {
    pub name: String,
    pub version: String,
    pub semver_level: String,
    pub artifacts: Vec<UpdateManifestArtifactV1>,
    pub compat: Option<UpdateManifestCompatV1>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct UpdateManifestRollbackV1 {
    pub previous_manifest_url: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UpdateManifestV1 {
    pub schema_version: String,
    pub channel: String,
    pub released_at: String,
    pub min_updater_version: String,
    pub packages: Vec<UpdateManifestPackageV1>,
    pub rollback: Option<UpdateManifestRollbackV1>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UpdateRuntimeSnapshot {
    pub updater_version: String,
    pub current_versions: HashMap<String, String>,
    pub supported_methods: Vec<String>,
    pub abi: String,
    pub platform: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UpdatePolicySnapshot {
    pub channel: String,
    pub allow_major_upgrade: bool,
    pub pinned_version: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PrepareOfflineUpdatePlanInput {
    pub manifest_json: String,
    pub manifest_sig: String,
    pub manifest_sig_encoding: Option<String>,
    pub manifest_public_key_b64: Option<String>,
    pub runtime: UpdateRuntimeSnapshot,
    pub policy: UpdatePolicySnapshot,
    pub artifacts_b64: HashMap<String, String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PreparedPackageUpdate {
    pub name: String,
    pub from_version: Option<String>,
    pub to_version: String,
    pub semver_level: String,
    pub platform: String,
    pub artifact_key: String,
    pub artifact_sha256: String,
    pub artifact_size_bytes: usize,
    pub artifact_payload_b64: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PreparedOfflineUpdatePlan {
    pub schema_version: String,
    pub channel: String,
    pub prepared_at_unix_ms: u128,
    pub rollback_previous_manifest_url: Option<String>,
    pub packages: Vec<PreparedPackageUpdate>,
    pub warnings: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OfflineUpdateExecutionResult {
    pub applied: bool,
    pub applied_packages: Vec<String>,
    pub rollback_triggered: bool,
    pub error: Option<String>,
}

pub trait OfflineUpdateApplier {
    fn capture_snapshot(&mut self) -> Result<Value>;
    fn activate_package(
        &mut self,
        pkg: &PreparedPackageUpdate,
        artifact_bytes: &[u8],
    ) -> Result<()>;
    fn rollback_to_snapshot(&mut self, snapshot: &Value) -> Result<()>;
}

pub fn prepare_offline_update_plan(
    input: PrepareOfflineUpdatePlanInput,
) -> Result<PreparedOfflineUpdatePlan> {
    let manifest: UpdateManifestV1 =
        serde_json::from_str(&input.manifest_json).context("parse manifest json failed")?;
    if manifest.schema_version != "1" {
        bail!(
            "unsupported manifest schema_version: {}",
            manifest.schema_version
        );
    }
    if manifest.channel != input.policy.channel {
        bail!(
            "manifest channel mismatch: expected={}, got={}",
            input.policy.channel,
            manifest.channel
        );
    }

    let sig_encoding = input
        .manifest_sig_encoding
        .as_deref()
        .unwrap_or("base64")
        .to_ascii_lowercase();
    let signature = decode_signature(&input.manifest_sig, &sig_encoding)?;
    let public_key_b64 = input
        .manifest_public_key_b64
        .as_deref()
        .context("manifest_public_key_b64 is required")?;
    let public_key = BASE64_STANDARD
        .decode(public_key_b64.trim())
        .context("decode manifest public key (base64) failed")?;
    let verified =
        verify_manifest_signature_ed25519(input.manifest_json.as_bytes(), &signature, &public_key)?;
    if !verified {
        bail!("manifest signature verification failed");
    }

    let mut warnings = Vec::new();
    let mut prepared = Vec::new();
    for pkg in &manifest.packages {
        let from_version = input.runtime.current_versions.get(&pkg.name).cloned();
        if from_version.as_deref() == Some(pkg.version.as_str()) {
            continue;
        }
        if let Some(pinned) = input.policy.pinned_version.as_deref() {
            if pinned != pkg.version {
                warnings.push(format!(
                    "skip package {}@{}: pinnedVersion={}",
                    pkg.name, pkg.version, pinned
                ));
                continue;
            }
        }
        if !input.policy.allow_major_upgrade && pkg.semver_level.eq_ignore_ascii_case("major") {
            bail!(
                "major upgrade rejected by policy: {}@{}",
                pkg.name,
                pkg.version
            );
        }
        if !input.policy.allow_major_upgrade {
            if let Some(old) = from_version.as_deref() {
                if is_major_upgrade(old, &pkg.version) {
                    bail!(
                        "major version jump rejected by policy: {} {} -> {}",
                        pkg.name,
                        old,
                        pkg.version
                    );
                }
            }
        }
        enforce_compat(pkg, &input.runtime)?;
        let artifact = pick_artifact(pkg, &input.runtime.platform)?;
        let artifact_key = make_artifact_key(&pkg.name, &pkg.version, &artifact.platform);
        let artifact_payload_b64 = input
            .artifacts_b64
            .get(&artifact_key)
            .with_context(|| format!("missing artifact payload for key: {}", artifact_key))?
            .clone();
        let artifact_bytes = BASE64_STANDARD
            .decode(artifact_payload_b64.trim())
            .with_context(|| format!("decode artifact base64 failed: {}", artifact_key))?;
        if artifact.size_bytes > 0 && artifact_bytes.len() != artifact.size_bytes {
            bail!(
                "artifact size mismatch for {}: expected={}, actual={}",
                artifact_key,
                artifact.size_bytes,
                artifact_bytes.len()
            );
        }
        let actual_sha = sha256_hex(&artifact_bytes);
        if normalize_hex(&actual_sha) != normalize_hex(&artifact.sha256) {
            bail!(
                "artifact sha256 mismatch for {}: expected={}, actual={}",
                artifact_key,
                artifact.sha256,
                actual_sha
            );
        }

        prepared.push(PreparedPackageUpdate {
            name: pkg.name.clone(),
            from_version,
            to_version: pkg.version.clone(),
            semver_level: pkg.semver_level.clone(),
            platform: artifact.platform.clone(),
            artifact_key,
            artifact_sha256: artifact.sha256.clone(),
            artifact_size_bytes: artifact.size_bytes,
            artifact_payload_b64,
        });
    }

    Ok(PreparedOfflineUpdatePlan {
        schema_version: "1".to_string(),
        channel: manifest.channel,
        prepared_at_unix_ms: now_ms(),
        rollback_previous_manifest_url: manifest
            .rollback
            .as_ref()
            .and_then(|x| x.previous_manifest_url.clone()),
        packages: prepared,
        warnings,
    })
}

pub fn execute_prepared_update_plan(
    applier: &mut dyn OfflineUpdateApplier,
    plan: &PreparedOfflineUpdatePlan,
) -> Result<OfflineUpdateExecutionResult> {
    let snapshot = applier.capture_snapshot()?;
    let mut applied_packages = Vec::new();
    for pkg in &plan.packages {
        let artifact = BASE64_STANDARD
            .decode(pkg.artifact_payload_b64.trim())
            .with_context(|| format!("decode artifact payload failed: {}", pkg.artifact_key));
        match artifact.and_then(|x| applier.activate_package(pkg, &x)) {
            Ok(_) => applied_packages.push(format!("{}@{}", pkg.name, pkg.to_version)),
            Err(err) => {
                applier.rollback_to_snapshot(&snapshot)?;
                return Ok(OfflineUpdateExecutionResult {
                    applied: false,
                    applied_packages,
                    rollback_triggered: true,
                    error: Some(err.to_string()),
                });
            }
        }
    }
    Ok(OfflineUpdateExecutionResult {
        applied: true,
        applied_packages,
        rollback_triggered: false,
        error: None,
    })
}

pub fn verify_manifest_signature_ed25519(
    manifest_bytes: &[u8],
    signature_bytes: &[u8],
    public_key_bytes: &[u8],
) -> Result<bool> {
    let out =
        aoem_bindings::ed25519_verify_v1_auto(public_key_bytes, manifest_bytes, signature_bytes)?;
    Ok(out.unwrap_or(false))
}

fn decode_signature(sig: &str, encoding: &str) -> Result<Vec<u8>> {
    let s = sig.trim();
    if encoding.eq_ignore_ascii_case("hex") {
        return decode_hex(s);
    }
    if encoding.eq_ignore_ascii_case("base64") {
        return BASE64_STANDARD
            .decode(s)
            .context("decode manifest signature (base64) failed");
    }
    bail!("unsupported manifest_sig_encoding: {}", encoding)
}

fn enforce_compat(pkg: &UpdateManifestPackageV1, runtime: &UpdateRuntimeSnapshot) -> Result<()> {
    let Some(compat) = pkg.compat.as_ref() else {
        return Ok(());
    };
    if let Some(abi) = compat.abi.as_deref() {
        if abi != runtime.abi {
            bail!(
                "compat abi mismatch for {}: expected={}, got={}",
                pkg.name,
                abi,
                runtime.abi
            );
        }
    }
    let reqs = compat.requires.clone().unwrap_or_default();
    if reqs.is_empty() {
        return Ok(());
    }
    let methods: HashSet<&str> = runtime
        .supported_methods
        .iter()
        .map(|x| x.as_str())
        .collect();
    for m in reqs {
        if !methods.contains(m.as_str()) {
            bail!("compat method missing for {}: {}", pkg.name, m);
        }
    }
    Ok(())
}

fn pick_artifact<'a>(
    pkg: &'a UpdateManifestPackageV1,
    platform: &str,
) -> Result<&'a UpdateManifestArtifactV1> {
    pkg.artifacts
        .iter()
        .find(|x| x.platform == platform)
        .with_context(|| {
            format!(
                "artifact not found for package={}, platform={}",
                pkg.name, platform
            )
        })
}

fn make_artifact_key(name: &str, version: &str, platform: &str) -> String {
    format!("{}@{}@{}", name, version, platform)
}

fn is_major_upgrade(from: &str, to: &str) -> bool {
    let a = parse_semver_major(from);
    let b = parse_semver_major(to);
    match (a, b) {
        (Some(x), Some(y)) => y > x,
        _ => false,
    }
}

fn parse_semver_major(v: &str) -> Option<u64> {
    let mut parts = v.trim().split('.');
    let major = parse_numeric_prefix(parts.next()?)?;
    let _minor = parse_numeric_prefix(parts.next()?)?;
    let _patch = parse_numeric_prefix(parts.next()?)?;
    Some(major)
}

fn parse_numeric_prefix(input: &str) -> Option<u64> {
    let digits: String = input.chars().take_while(|c| c.is_ascii_digit()).collect();
    if digits.is_empty() {
        return None;
    }
    digits.parse::<u64>().ok()
}

fn normalize_hex(v: &str) -> String {
    v.trim().trim_start_matches("0x").to_ascii_lowercase()
}

fn sha256_hex(input: &[u8]) -> String {
    let mut h = Sha256::new();
    h.update(input);
    let bytes = h.finalize();
    let mut out = String::with_capacity(bytes.len() * 2);
    for b in bytes {
        out.push_str(format!("{:02x}", b).as_str());
    }
    out
}

fn decode_hex(v: &str) -> Result<Vec<u8>> {
    let clean = normalize_hex(v);
    if !clean.len().is_multiple_of(2) {
        bail!("invalid hex length");
    }
    if !clean.chars().all(|c| c.is_ascii_hexdigit()) {
        bail!("invalid hex characters");
    }
    let mut out = Vec::with_capacity(clean.len() / 2);
    let bytes = clean.as_bytes();
    for i in (0..bytes.len()).step_by(2) {
        let hi = (bytes[i] as char)
            .to_digit(16)
            .context("invalid hex digit")?;
        let lo = (bytes[i + 1] as char)
            .to_digit(16)
            .context("invalid hex digit")?;
        out.push(((hi << 4) | lo) as u8);
    }
    Ok(out)
}

fn now_ms() -> u128 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|x| x.as_millis())
        .unwrap_or(0)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_parse_semver_major() {
        assert_eq!(parse_semver_major("1.2.3"), Some(1));
        assert_eq!(parse_semver_major("2.0.0-beta.1"), Some(2));
        assert_eq!(parse_semver_major("x.y.z"), None);
    }

    #[test]
    fn test_hex_roundtrip() {
        let raw = "0a10ff";
        let b = decode_hex(raw).expect("decode hex");
        assert_eq!(sha256_hex(&b).len(), 64);
        assert_eq!(normalize_hex("0x0A10fF"), raw);
    }
}
