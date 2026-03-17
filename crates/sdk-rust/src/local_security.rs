#![forbid(unsafe_code)]

use std::{collections::HashMap, fs, path::Path};

use aes_gcm::aead::{Aead, KeyInit, Payload};
use aes_gcm::{Aes256Gcm, Nonce};
use anyhow::{anyhow, bail, Context, Result};
use argon2::password_hash::{PasswordHash, PasswordHasher, PasswordVerifier, SaltString};
use argon2::Argon2;
use base64::engine::general_purpose::STANDARD as B64;
use base64::Engine;
use rand::rngs::OsRng;
use rand::RngCore;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum KycMode {
    None,
    Basic,
    Enhanced,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UserProfile {
    pub user_id: String,
    pub uca_id: Option<String>,
    pub username: Option<String>,
    pub display_name: Option<String>,
    pub email: Option<String>,
    pub phone: Option<String>,
    pub avatar_url: Option<String>,
    pub locale: Option<String>,
    pub kyc_mode: KycMode,
    pub kyc_status: Option<String>,
    pub updated_at_unix_ms: u128,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum KdfAlgorithm {
    Argon2id,
    Scrypt,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct KdfParams {
    pub algorithm: KdfAlgorithm,
    pub memory_kb: Option<u32>,
    pub time_cost: Option<u32>,
    pub parallelism: Option<u32>,
}

impl Default for KdfParams {
    fn default() -> Self {
        Self {
            algorithm: KdfAlgorithm::Argon2id,
            memory_kb: Some(65_536),
            time_cost: Some(3),
            parallelism: Some(1),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum LocalDataPrivacyMode {
    Aead,
    PrivacyCommitment,
    PrivacyZk,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LocalDataProtectionPolicy {
    pub mode: LocalDataPrivacyMode,
    pub kdf: KdfParams,
    pub device_binding: bool,
    pub aoem_preferred: bool,
    pub zk_proof_type: Option<String>,
}

impl Default for LocalDataProtectionPolicy {
    fn default() -> Self {
        Self {
            mode: LocalDataPrivacyMode::Aead,
            kdf: KdfParams::default(),
            device_binding: true,
            aoem_preferred: true,
            zk_proof_type: None,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LocalDataSeal {
    pub data_id: String,
    pub commitment: Option<String>,
    pub cipher_hash: String,
    pub policy_version: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LocalDataProtectResult {
    pub data_id: String,
    pub cipher_text: String,
    pub nonce: String,
    pub tag: Option<String>,
    pub seal: LocalDataSeal,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LocalDataRecoverResult {
    pub data_id: String,
    pub plain_text: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ZkProofBundle {
    pub proof_type: String,
    pub proof: String,
    pub public_inputs_hash: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct AoemBulletproofProofEnvelopeV1 {
    bits: u32,
    commitment_b64: String,
    proof_b64: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct AoemRingctProofEnvelopeV1 {
    ring_size: u32,
    tx_encoding: u32,
    tx_payload_b64: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct AoemGroth16ProofEnvelopeV1 {
    vk_b64: String,
    proof_b64: String,
    public_inputs_b64: String,
}

#[derive(Debug, Clone)]
pub struct RegisterUserRequest {
    pub uca_id: Option<String>,
    pub username: Option<String>,
    pub display_name: Option<String>,
    pub email: Option<String>,
    pub phone: Option<String>,
    pub password: String,
    pub locale: Option<String>,
    pub kyc_mode: KycMode,
}

#[derive(Debug, Clone)]
pub struct UpdateUserProfileRequest {
    pub user_id: String,
    pub display_name: Option<String>,
    pub email: Option<String>,
    pub phone: Option<String>,
    pub avatar_url: Option<String>,
    pub locale: Option<String>,
}

#[derive(Debug, Clone)]
pub struct ChangePasswordRequest {
    pub user_id: String,
    pub old_password: String,
    pub new_password: String,
    pub reencrypt_local_data: bool,
}

#[derive(Debug, Clone)]
pub struct ProtectLocalDataRequest {
    pub user_id: String,
    pub password: String,
    pub data_id: String,
    pub plain_text: String,
    pub policy_override: Option<LocalDataProtectionPolicy>,
}

#[derive(Debug, Clone)]
pub struct RecoverLocalDataRequest {
    pub user_id: String,
    pub password: String,
    pub data_id: String,
}

#[derive(Debug, Clone)]
pub struct GenerateZkProofRequest {
    pub user_id: String,
    pub data_id: String,
    pub challenge: String,
    pub proof_type: Option<String>,
}

#[derive(Debug, Clone)]
pub struct VerifyZkProofRequest {
    pub user_id: String,
    pub data_id: String,
    pub challenge: String,
    pub proof_bundle: ZkProofBundle,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct LocalProtectedData {
    cipher_text_b64: String,
    nonce_b64: String,
    seal: LocalDataSeal,
    policy: LocalDataProtectionPolicy,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct UserRecord {
    profile: UserProfile,
    password_hash: String,
    salt_b64: String,
    policy: LocalDataProtectionPolicy,
    data: HashMap<String, LocalProtectedData>,
}

#[derive(Debug, Default, Clone, Serialize, Deserialize)]
pub struct LocalSecurityManager {
    users: HashMap<String, UserRecord>,
    next_user_seq: u64,
}

impl LocalSecurityManager {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn export_json(&self) -> Result<String> {
        serde_json::to_string_pretty(self).context("serialize local security snapshot failed")
    }

    pub fn import_json(snapshot: &str) -> Result<Self> {
        let mgr: LocalSecurityManager =
            serde_json::from_str(snapshot).context("deserialize local security snapshot failed")?;
        Ok(mgr)
    }

    pub fn save_to_file<P: AsRef<Path>>(&self, path: P) -> Result<()> {
        let json = self.export_json()?;
        let p = path.as_ref();
        if let Some(parent) = p.parent() {
            fs::create_dir_all(parent).with_context(|| {
                format!(
                    "create local security parent dir failed: {}",
                    parent.display()
                )
            })?;
        }
        fs::write(p, json)
            .with_context(|| format!("write local security snapshot failed: {}", p.display()))
    }

    pub fn load_from_file<P: AsRef<Path>>(path: P) -> Result<Self> {
        let p = path.as_ref();
        let content = fs::read_to_string(p)
            .with_context(|| format!("read local security snapshot failed: {}", p.display()))?;
        Self::import_json(&content)
    }

    pub fn register_user(&mut self, req: RegisterUserRequest) -> Result<UserProfile> {
        if req.password.len() < 8 {
            bail!("password must be at least 8 chars");
        }
        self.next_user_seq = self.next_user_seq.saturating_add(1);
        let user_id = format!("usr_{}_{}", now_ms(), self.next_user_seq);

        let mut salt = [0u8; 16];
        OsRng.fill_bytes(&mut salt);
        let password_hash =
            hash_password(&req.password, &salt).context("hash user password failed")?;

        let profile = UserProfile {
            user_id: user_id.clone(),
            uca_id: req.uca_id,
            username: req.username,
            display_name: req.display_name,
            email: req.email,
            phone: req.phone,
            avatar_url: None,
            locale: req.locale,
            kyc_mode: req.kyc_mode,
            kyc_status: Some("none".to_string()),
            updated_at_unix_ms: now_ms(),
        };

        self.users.insert(
            user_id,
            UserRecord {
                profile: profile.clone(),
                password_hash,
                salt_b64: B64.encode(salt),
                policy: LocalDataProtectionPolicy::default(),
                data: HashMap::new(),
            },
        );
        Ok(profile)
    }

    pub fn get_profile(&self, user_id: &str) -> Option<UserProfile> {
        self.users.get(user_id).map(|x| x.profile.clone())
    }

    pub fn get_profile_by_uca(&self, uca_id: &str) -> Option<UserProfile> {
        self.users
            .values()
            .find(|x| x.profile.uca_id.as_deref() == Some(uca_id))
            .map(|x| x.profile.clone())
    }

    pub fn update_profile(&mut self, req: UpdateUserProfileRequest) -> Result<UserProfile> {
        let rec = self
            .users
            .get_mut(&req.user_id)
            .ok_or_else(|| anyhow!("user not found"))?;
        if req.display_name.is_some() {
            rec.profile.display_name = req.display_name;
        }
        if req.email.is_some() {
            rec.profile.email = req.email;
        }
        if req.phone.is_some() {
            rec.profile.phone = req.phone;
        }
        if req.avatar_url.is_some() {
            rec.profile.avatar_url = req.avatar_url;
        }
        if req.locale.is_some() {
            rec.profile.locale = req.locale;
        }
        rec.profile.updated_at_unix_ms = now_ms();
        Ok(rec.profile.clone())
    }

    pub fn set_kyc_preference(&mut self, user_id: &str, mode: KycMode) -> Result<UserProfile> {
        let rec = self
            .users
            .get_mut(user_id)
            .ok_or_else(|| anyhow!("user not found"))?;
        rec.profile.kyc_mode = mode.clone();
        rec.profile.kyc_status = Some(match mode {
            KycMode::None => "none".to_string(),
            _ => "pending".to_string(),
        });
        rec.profile.updated_at_unix_ms = now_ms();
        Ok(rec.profile.clone())
    }

    pub fn change_password(&mut self, req: ChangePasswordRequest) -> Result<()> {
        if req.new_password.len() < 8 {
            bail!("new password must be at least 8 chars");
        }
        let rec = self
            .users
            .get_mut(&req.user_id)
            .ok_or_else(|| anyhow!("user not found"))?;
        verify_password(&req.old_password, &rec.password_hash)
            .context("old password verification failed")?;

        let old_salt = B64
            .decode(&rec.salt_b64)
            .context("decode old salt failed")?;
        let old_key = derive_key(&req.old_password, &old_salt, &rec.policy.kdf)?;

        let mut new_salt = [0u8; 16];
        OsRng.fill_bytes(&mut new_salt);
        let new_password_hash =
            hash_password(&req.new_password, &new_salt).context("hash new password failed")?;
        let new_key = derive_key(&req.new_password, &new_salt, &rec.policy.kdf)?;

        if req.reencrypt_local_data {
            let mut reencrypted: HashMap<String, LocalProtectedData> = HashMap::new();
            for (data_id, item) in &rec.data {
                let plain = decrypt_bytes(
                    &old_key,
                    &item.nonce_b64,
                    &item.cipher_text_b64,
                    data_id.as_bytes(),
                )?;
                let policy = item.policy.clone();
                let protected =
                    encrypt_bytes(&new_key, data_id, &plain, &req.user_id, &policy.mode)?;
                reencrypted.insert(
                    data_id.clone(),
                    LocalProtectedData {
                        cipher_text_b64: protected.cipher_text,
                        nonce_b64: protected.nonce,
                        seal: protected.seal,
                        policy,
                    },
                );
            }
            rec.data = reencrypted;
        }

        rec.password_hash = new_password_hash;
        rec.salt_b64 = B64.encode(new_salt);
        rec.profile.updated_at_unix_ms = now_ms();
        Ok(())
    }

    pub fn get_policy(&self, user_id: &str) -> Result<LocalDataProtectionPolicy> {
        let rec = self
            .users
            .get(user_id)
            .ok_or_else(|| anyhow!("user not found"))?;
        Ok(rec.policy.clone())
    }

    pub fn set_policy(&mut self, user_id: &str, policy: LocalDataProtectionPolicy) -> Result<()> {
        let rec = self
            .users
            .get_mut(user_id)
            .ok_or_else(|| anyhow!("user not found"))?;
        rec.policy = policy;
        rec.profile.updated_at_unix_ms = now_ms();
        Ok(())
    }

    pub fn protect_local_data(
        &mut self,
        req: ProtectLocalDataRequest,
    ) -> Result<LocalDataProtectResult> {
        let rec = self
            .users
            .get_mut(&req.user_id)
            .ok_or_else(|| anyhow!("user not found"))?;
        verify_password(&req.password, &rec.password_hash).context("password verify failed")?;
        let salt = B64.decode(&rec.salt_b64).context("decode salt failed")?;
        let policy = req.policy_override.unwrap_or_else(|| rec.policy.clone());
        let key = derive_key(&req.password, &salt, &policy.kdf)?;
        let protected = encrypt_bytes(
            &key,
            &req.data_id,
            req.plain_text.as_bytes(),
            &req.user_id,
            &policy.mode,
        )?;
        rec.data.insert(
            req.data_id.clone(),
            LocalProtectedData {
                cipher_text_b64: protected.cipher_text.clone(),
                nonce_b64: protected.nonce.clone(),
                seal: protected.seal.clone(),
                policy,
            },
        );
        Ok(LocalDataProtectResult {
            data_id: req.data_id,
            cipher_text: protected.cipher_text,
            nonce: protected.nonce,
            tag: None,
            seal: protected.seal,
        })
    }

    pub fn recover_local_data(
        &self,
        req: RecoverLocalDataRequest,
    ) -> Result<LocalDataRecoverResult> {
        let rec = self
            .users
            .get(&req.user_id)
            .ok_or_else(|| anyhow!("user not found"))?;
        verify_password(&req.password, &rec.password_hash).context("password verify failed")?;
        let item = rec
            .data
            .get(&req.data_id)
            .ok_or_else(|| anyhow!("data not found"))?;
        let salt = B64.decode(&rec.salt_b64).context("decode salt failed")?;
        let key = derive_key(&req.password, &salt, &item.policy.kdf)?;
        let plain = decrypt_bytes(
            &key,
            &item.nonce_b64,
            &item.cipher_text_b64,
            req.data_id.as_bytes(),
        )?;
        Ok(LocalDataRecoverResult {
            data_id: req.data_id,
            plain_text: String::from_utf8(plain).context("plain text is not valid utf8")?,
        })
    }

    pub fn get_local_data_seal(&self, user_id: &str, data_id: &str) -> Result<LocalDataSeal> {
        let rec = self
            .users
            .get(user_id)
            .ok_or_else(|| anyhow!("user not found"))?;
        let item = rec
            .data
            .get(data_id)
            .ok_or_else(|| anyhow!("data not found"))?;
        Ok(item.seal.clone())
    }

    pub fn generate_local_data_zk_proof(
        &self,
        req: GenerateZkProofRequest,
    ) -> Result<ZkProofBundle> {
        let rec = self
            .users
            .get(&req.user_id)
            .ok_or_else(|| anyhow!("user not found"))?;
        let seal = self.get_local_data_seal(&req.user_id, &req.data_id)?;
        let proof_type = req
            .proof_type
            .or_else(|| rec.policy.zk_proof_type.clone())
            .unwrap_or_else(|| "bulletproof".to_string());
        let commitment = seal.commitment.unwrap_or_else(|| seal.cipher_hash.clone());

        if rec.policy.aoem_preferred {
            if let Some(bundle) = try_generate_aoem_bulletproof_bundle(
                &req.user_id,
                &req.data_id,
                &req.challenge,
                &commitment,
                &proof_type,
            )? {
                return Ok(bundle);
            }
            if let Some(bundle) = try_generate_aoem_ringct_bundle(
                &req.user_id,
                &req.data_id,
                &req.challenge,
                &commitment,
                &proof_type,
            )? {
                return Ok(bundle);
            }
            if let Some(bundle) = try_generate_aoem_groth16_bundle(
                &req.user_id,
                &req.data_id,
                &req.challenge,
                &commitment,
                &proof_type,
            )? {
                return Ok(bundle);
            }
        }

        let proof_bytes = sha256_bytes(
            [
                b"novovm_local_zk_stub".as_slice(),
                req.user_id.as_bytes(),
                req.data_id.as_bytes(),
                req.challenge.as_bytes(),
                commitment.as_bytes(),
                proof_type.as_bytes(),
            ]
            .concat()
            .as_slice(),
        );
        Ok(ZkProofBundle {
            proof_type,
            proof: B64.encode(proof_bytes),
            public_inputs_hash: Some(sha256_hex(req.challenge.as_bytes())),
        })
    }

    pub fn verify_local_data_zk_proof(&self, req: VerifyZkProofRequest) -> Result<bool> {
        if let Some(ok) = try_verify_aoem_bulletproof_bundle(&req.proof_bundle)? {
            return Ok(ok);
        }
        if let Some(ok) = try_verify_aoem_ringct_bundle(&req.proof_bundle)? {
            return Ok(ok);
        }
        if let Some(ok) = try_verify_aoem_groth16_bundle(&req.proof_bundle)? {
            return Ok(ok);
        }
        let expected = self.generate_local_data_zk_proof(GenerateZkProofRequest {
            user_id: req.user_id,
            data_id: req.data_id,
            challenge: req.challenge,
            proof_type: Some(req.proof_bundle.proof_type.clone()),
        })?;
        Ok(expected.proof == req.proof_bundle.proof)
    }
}

fn try_generate_aoem_bulletproof_bundle(
    user_id: &str,
    data_id: &str,
    challenge: &str,
    commitment: &str,
    proof_type: &str,
) -> Result<Option<ZkProofBundle>> {
    if !proof_type.eq_ignore_ascii_case("bulletproof")
        && !proof_type.eq_ignore_ascii_case("aoem_bulletproof_v1")
    {
        return Ok(None);
    }
    let amount_seed = sha256_bytes(
        [
            b"novovm_local_data_aoem_bulletproof_amount".as_slice(),
            user_id.as_bytes(),
            data_id.as_bytes(),
            challenge.as_bytes(),
            commitment.as_bytes(),
        ]
        .concat()
        .as_slice(),
    );
    let amount = u128::from_le_bytes(
        amount_seed[0..16]
            .try_into()
            .map_err(|_| anyhow!("build aoem bulletproof amount failed"))?,
    );
    let bits = 64u32;
    let Some((aoem_commitment, aoem_proof)) =
        aoem_bindings::bulletproof_prove_v1_auto(amount, bits)?
    else {
        return Ok(None);
    };
    let envelope = AoemBulletproofProofEnvelopeV1 {
        bits,
        commitment_b64: B64.encode(aoem_commitment),
        proof_b64: B64.encode(aoem_proof),
    };
    let envelope_bytes =
        serde_json::to_vec(&envelope).context("serialize aoem bulletproof envelope failed")?;
    Ok(Some(ZkProofBundle {
        proof_type: "aoem_bulletproof_v1".to_string(),
        proof: B64.encode(envelope_bytes),
        public_inputs_hash: Some(sha256_hex(challenge.as_bytes())),
    }))
}

fn try_verify_aoem_bulletproof_bundle(bundle: &ZkProofBundle) -> Result<Option<bool>> {
    if !bundle
        .proof_type
        .eq_ignore_ascii_case("aoem_bulletproof_v1")
    {
        return Ok(None);
    }
    let envelope_raw = B64
        .decode(&bundle.proof)
        .context("decode aoem bulletproof envelope failed")?;
    let envelope: AoemBulletproofProofEnvelopeV1 =
        serde_json::from_slice(&envelope_raw).context("parse aoem bulletproof envelope failed")?;
    let commitment = B64
        .decode(&envelope.commitment_b64)
        .context("decode aoem bulletproof commitment failed")?;
    let proof = B64
        .decode(&envelope.proof_b64)
        .context("decode aoem bulletproof proof failed")?;
    let verified = aoem_bindings::bulletproof_verify_v1_auto(&commitment, &proof, envelope.bits)?
        .unwrap_or(false);
    Ok(Some(verified))
}

fn try_generate_aoem_ringct_bundle(
    user_id: &str,
    data_id: &str,
    challenge: &str,
    commitment: &str,
    proof_type: &str,
) -> Result<Option<ZkProofBundle>> {
    if !proof_type.eq_ignore_ascii_case("ringct")
        && !proof_type.eq_ignore_ascii_case("aoem_ringct_v1")
    {
        return Ok(None);
    }
    let amount_seed = sha256_bytes(
        [
            b"novovm_local_data_aoem_ringct_amount".as_slice(),
            user_id.as_bytes(),
            data_id.as_bytes(),
            challenge.as_bytes(),
            commitment.as_bytes(),
        ]
        .concat()
        .as_slice(),
    );
    let amount = u128::from_le_bytes(
        amount_seed[0..16]
            .try_into()
            .map_err(|_| anyhow!("build aoem ringct amount failed"))?,
    );
    let ring_size = 8u32;
    let tx_encoding = 0u32;
    let message = [
        b"novovm_local_data_aoem_ringct_message".as_slice(),
        user_id.as_bytes(),
        data_id.as_bytes(),
        challenge.as_bytes(),
        commitment.as_bytes(),
    ]
    .concat();
    let Some(tx_payload) = aoem_bindings::ringct_prove_v1_auto(&message, amount, ring_size)? else {
        return Ok(None);
    };
    let envelope = AoemRingctProofEnvelopeV1 {
        ring_size,
        tx_encoding,
        tx_payload_b64: B64.encode(tx_payload),
    };
    let envelope_bytes =
        serde_json::to_vec(&envelope).context("serialize aoem ringct envelope failed")?;
    Ok(Some(ZkProofBundle {
        proof_type: "aoem_ringct_v1".to_string(),
        proof: B64.encode(envelope_bytes),
        public_inputs_hash: Some(sha256_hex(challenge.as_bytes())),
    }))
}

fn try_verify_aoem_ringct_bundle(bundle: &ZkProofBundle) -> Result<Option<bool>> {
    if !bundle.proof_type.eq_ignore_ascii_case("aoem_ringct_v1") {
        return Ok(None);
    }
    let envelope_raw = B64
        .decode(&bundle.proof)
        .context("decode aoem ringct envelope failed")?;
    let envelope: AoemRingctProofEnvelopeV1 =
        serde_json::from_slice(&envelope_raw).context("parse aoem ringct envelope failed")?;
    let tx_payload = B64
        .decode(&envelope.tx_payload_b64)
        .context("decode aoem ringct tx payload failed")?;
    let verified =
        aoem_bindings::ringct_verify_v1_auto(&tx_payload, envelope.tx_encoding)?.unwrap_or(false);
    Ok(Some(verified))
}

fn try_generate_aoem_groth16_bundle(
    user_id: &str,
    data_id: &str,
    challenge: &str,
    commitment: &str,
    proof_type: &str,
) -> Result<Option<ZkProofBundle>> {
    if !proof_type.eq_ignore_ascii_case("groth16")
        && !proof_type.eq_ignore_ascii_case("aoem_groth16_v1")
    {
        return Ok(None);
    }
    let witness_seed = sha256_bytes(
        [
            b"novovm_local_data_aoem_groth16_witness".as_slice(),
            user_id.as_bytes(),
            data_id.as_bytes(),
            challenge.as_bytes(),
            commitment.as_bytes(),
        ]
        .concat()
        .as_slice(),
    );
    // AOEM groth16 witness v1 expects 24 bytes [a:u64][b:u64][c:u64].
    let mut witness = Vec::with_capacity(24);
    witness.extend_from_slice(&witness_seed[0..8]);
    witness.extend_from_slice(&witness_seed[8..16]);
    witness.extend_from_slice(&witness_seed[16..24]);

    let Some((vk, proof, public_inputs)) = aoem_bindings::groth16_prove_v1_auto(&witness)? else {
        return Ok(None);
    };
    let envelope = AoemGroth16ProofEnvelopeV1 {
        vk_b64: B64.encode(vk),
        proof_b64: B64.encode(proof),
        public_inputs_b64: B64.encode(public_inputs),
    };
    let envelope_bytes =
        serde_json::to_vec(&envelope).context("serialize aoem groth16 envelope failed")?;
    Ok(Some(ZkProofBundle {
        proof_type: "aoem_groth16_v1".to_string(),
        proof: B64.encode(envelope_bytes),
        public_inputs_hash: Some(sha256_hex(challenge.as_bytes())),
    }))
}

fn try_verify_aoem_groth16_bundle(bundle: &ZkProofBundle) -> Result<Option<bool>> {
    if !bundle.proof_type.eq_ignore_ascii_case("aoem_groth16_v1") {
        return Ok(None);
    }
    let envelope_raw = B64
        .decode(&bundle.proof)
        .context("decode aoem groth16 envelope failed")?;
    let envelope: AoemGroth16ProofEnvelopeV1 =
        serde_json::from_slice(&envelope_raw).context("parse aoem groth16 envelope failed")?;
    let vk = B64
        .decode(&envelope.vk_b64)
        .context("decode aoem groth16 vk failed")?;
    let proof = B64
        .decode(&envelope.proof_b64)
        .context("decode aoem groth16 proof failed")?;
    let public_inputs = B64
        .decode(&envelope.public_inputs_b64)
        .context("decode aoem groth16 public_inputs failed")?;
    let verified =
        aoem_bindings::groth16_verify_v1_auto(&vk, &proof, &public_inputs)?.unwrap_or(false);
    Ok(Some(verified))
}

#[derive(Debug)]
struct EncryptResult {
    cipher_text: String,
    nonce: String,
    seal: LocalDataSeal,
}

fn hash_password(password: &str, salt_raw: &[u8]) -> Result<String> {
    let salt =
        SaltString::encode_b64(salt_raw).map_err(|e| anyhow!("build salt string failed: {e:?}"))?;
    let argon = Argon2::default();
    let out = argon
        .hash_password(password.as_bytes(), &salt)
        .map_err(|e| anyhow!("argon2 hash failed: {e:?}"))?;
    Ok(out.to_string())
}

fn verify_password(password: &str, hash: &str) -> Result<()> {
    let parsed =
        PasswordHash::new(hash).map_err(|e| anyhow!("parse password hash failed: {e:?}"))?;
    Argon2::default()
        .verify_password(password.as_bytes(), &parsed)
        .map_err(|e| anyhow!("password mismatch: {e:?}"))
}

fn derive_key(password: &str, salt: &[u8], kdf: &KdfParams) -> Result<[u8; 32]> {
    let mut out = [0u8; 32];
    match kdf.algorithm {
        KdfAlgorithm::Argon2id | KdfAlgorithm::Scrypt => {
            // For MVP we use Argon2id path for both and keep algorithm flag for future expansion.
            Argon2::default()
                .hash_password_into(password.as_bytes(), salt, &mut out)
                .map_err(|e| anyhow!("derive key failed: {e:?}"))?;
        }
    }
    Ok(out)
}

fn encrypt_bytes(
    key: &[u8; 32],
    data_id: &str,
    plain: &[u8],
    user_id: &str,
    mode: &LocalDataPrivacyMode,
) -> Result<EncryptResult> {
    let cipher = Aes256Gcm::new_from_slice(key).context("init aes-gcm failed")?;
    let mut nonce = [0u8; 12];
    OsRng.fill_bytes(&mut nonce);
    let cipher_text = cipher
        .encrypt(
            Nonce::from_slice(&nonce),
            Payload {
                msg: plain,
                aad: data_id.as_bytes(),
            },
        )
        .map_err(|e| anyhow!("encrypt failed: {e:?}"))?;
    let cipher_hash = sha256_hex(&cipher_text);
    let commitment = match mode {
        LocalDataPrivacyMode::Aead => None,
        LocalDataPrivacyMode::PrivacyCommitment | LocalDataPrivacyMode::PrivacyZk => {
            Some(sha256_hex(
                [
                    b"novovm_local_commitment".as_slice(),
                    user_id.as_bytes(),
                    data_id.as_bytes(),
                    cipher_hash.as_bytes(),
                ]
                .concat()
                .as_slice(),
            ))
        }
    };
    Ok(EncryptResult {
        cipher_text: B64.encode(cipher_text),
        nonce: B64.encode(nonce),
        seal: LocalDataSeal {
            data_id: data_id.to_string(),
            commitment,
            cipher_hash,
            policy_version: Some("v1".to_string()),
        },
    })
}

fn decrypt_bytes(key: &[u8; 32], nonce_b64: &str, cipher_b64: &str, aad: &[u8]) -> Result<Vec<u8>> {
    let nonce = B64.decode(nonce_b64).context("decode nonce failed")?;
    if nonce.len() != 12 {
        bail!("invalid nonce length");
    }
    let cipher_text = B64.decode(cipher_b64).context("decode cipher failed")?;
    let cipher = Aes256Gcm::new_from_slice(key).context("init aes-gcm failed")?;
    cipher
        .decrypt(
            Nonce::from_slice(&nonce),
            Payload {
                msg: &cipher_text,
                aad,
            },
        )
        .map_err(|e| anyhow!("decrypt failed: {e:?}"))
}

fn sha256_hex(bytes: &[u8]) -> String {
    let out = Sha256::digest(bytes);
    hex_lower(&out)
}

fn sha256_bytes(bytes: &[u8]) -> Vec<u8> {
    Sha256::digest(bytes).to_vec()
}

fn hex_lower(bytes: &[u8]) -> String {
    let mut s = String::with_capacity(bytes.len() * 2);
    for b in bytes {
        use std::fmt::Write as _;
        let _ = write!(&mut s, "{:02x}", b);
    }
    s
}

fn now_ms() -> u128 {
    use std::time::{Duration, SystemTime, UNIX_EPOCH};
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_else(|_| Duration::from_millis(0))
        .as_millis()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn local_security_password_change_reencrypt_roundtrip() {
        let mut m = LocalSecurityManager::new();
        let p = m
            .register_user(RegisterUserRequest {
                uca_id: Some("uca_1".to_string()),
                username: Some("alice".to_string()),
                display_name: Some("Alice".to_string()),
                email: None,
                phone: None,
                password: "Password_123".to_string(),
                locale: Some("zh-CN".to_string()),
                kyc_mode: KycMode::None,
            })
            .expect("register must pass");
        m.protect_local_data(ProtectLocalDataRequest {
            user_id: p.user_id.clone(),
            password: "Password_123".to_string(),
            data_id: "wallet_seed".to_string(),
            plain_text: "secret-seed".to_string(),
            policy_override: None,
        })
        .expect("protect must pass");

        m.change_password(ChangePasswordRequest {
            user_id: p.user_id.clone(),
            old_password: "Password_123".to_string(),
            new_password: "Password_456".to_string(),
            reencrypt_local_data: true,
        })
        .expect("change password must pass");

        let out = m
            .recover_local_data(RecoverLocalDataRequest {
                user_id: p.user_id,
                password: "Password_456".to_string(),
                data_id: "wallet_seed".to_string(),
            })
            .expect("recover must pass");
        assert_eq!(out.plain_text, "secret-seed");
    }

    #[test]
    fn local_security_snapshot_roundtrip() {
        let mut m = LocalSecurityManager::new();
        let p = m
            .register_user(RegisterUserRequest {
                uca_id: Some("uca_2".to_string()),
                username: Some("bob".to_string()),
                display_name: Some("Bob".to_string()),
                email: None,
                phone: None,
                password: "Password_abc".to_string(),
                locale: Some("zh-CN".to_string()),
                kyc_mode: KycMode::None,
            })
            .expect("register must pass");
        m.protect_local_data(ProtectLocalDataRequest {
            user_id: p.user_id.clone(),
            password: "Password_abc".to_string(),
            data_id: "wallet_seed".to_string(),
            plain_text: "seed-bob".to_string(),
            policy_override: None,
        })
        .expect("protect must pass");

        let json = m.export_json().expect("export json must pass");
        let m2 = LocalSecurityManager::import_json(&json).expect("import json must pass");
        let out = m2
            .recover_local_data(RecoverLocalDataRequest {
                user_id: p.user_id,
                password: "Password_abc".to_string(),
                data_id: "wallet_seed".to_string(),
            })
            .expect("recover must pass");
        assert_eq!(out.plain_text, "seed-bob");
    }
}
