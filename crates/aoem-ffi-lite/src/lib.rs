use base64::engine::general_purpose::STANDARD as BASE64_STANDARD;
use base64::Engine as _;
use serde::Deserialize;
use sha2::Digest as _;
use std::cell::RefCell;
use std::ffi::{c_char, c_void, CString};
use std::ptr;
use std::slice;
use std::sync::OnceLock;

const RC_OK: i32 = 0;
const RC_PARAM_NULL: i32 = 1001;
const RC_PARAM_INVALID: i32 = 1002;
const RC_UNSUPPORTED: i32 = 2001;
const RC_RUNTIME: i32 = -3001;
const ABI_V1: u32 = 1;

#[repr(C)]
struct LiteCtx {
    created_at_ms: u64,
}

#[derive(Deserialize)]
struct RingVerifyBatchItem {
    #[serde(rename = "signatureJsonBase64")]
    signature_json_base64: String,
    #[serde(rename = "messageBase64", default)]
    message_base64: String,
    amount: AmountField,
}

#[derive(Deserialize)]
struct BulletproofVerifyBatchItem {
    #[serde(rename = "commitmentBase64")]
    commitment_base64: String,
    #[serde(rename = "proofBase64")]
    proof_base64: String,
    bits: u32,
}

#[derive(Deserialize)]
struct RingctVerifyBatchItem {
    #[serde(rename = "txPayloadBase64")]
    tx_payload_base64: String,
    #[serde(rename = "txEncoding", default)]
    tx_encoding: u32,
}

#[derive(Deserialize)]
#[serde(untagged)]
enum AmountField {
    Str(String),
    Num(u64),
}

thread_local! {
    static LAST_ERROR: RefCell<CString> = RefCell::new(cstring_no_nul("ok"));
    static LITE_DYNLIB: RefCell<Option<Result<aoem_bindings::AoemDyn, String>>> = const { RefCell::new(None) };
}

static VERSION_STRING: OnceLock<CString> = OnceLock::new();
static CAPABILITIES_JSON: OnceLock<CString> = OnceLock::new();

fn cstring_no_nul(text: &str) -> CString {
    let sanitized = text.replace('\0', " ");
    CString::new(sanitized).unwrap_or_else(|_| CString::new("invalid").expect("cstring literal"))
}

fn set_last_error(text: &str) {
    LAST_ERROR.with(|slot| {
        *slot.borrow_mut() = cstring_no_nul(text);
    });
}

fn clear_last_error() {
    set_last_error("ok");
}

fn last_error_ptr() -> *const c_char {
    LAST_ERROR.with(|slot| slot.borrow().as_ptr())
}

fn with_dynlib<T>(
    f: impl FnOnce(&aoem_bindings::AoemDyn) -> Result<T, String>,
) -> Result<T, String> {
    LITE_DYNLIB.with(|slot| {
        let mut slot = slot.borrow_mut();
        if slot.is_none() {
            let loaded = {
                let dll_path = aoem_bindings::default_host_dll_path();
                // Safety: loading trusted AOEM runtime from operator-provided install path.
                unsafe { aoem_bindings::AoemDyn::load(&dll_path) }.map_err(|e| e.to_string())
            };
            *slot = Some(loaded);
        }
        match slot.as_ref().expect("lite dynlib slot initialized") {
            Ok(dynlib) => f(dynlib),
            Err(err) => Err(err.clone()),
        }
    })
}

fn detect_version_string() -> CString {
    let text = with_dynlib(|dynlib| Ok(dynlib.version()))
        .unwrap_or_else(|_| "aoem-unavailable".to_string());
    cstring_no_nul(&text)
}

fn detect_capabilities_json() -> CString {
    let text = with_dynlib(|dynlib| {
        dynlib
            .capabilities()
            .map(|v| v.to_string())
            .map_err(|e| e.to_string())
    })
    .unwrap_or_else(|err| {
        serde_json::json!({
            "available": false,
            "reason": err
        })
        .to_string()
    });
    cstring_no_nul(&text)
}

fn is_unsupported_error(err: &str) -> bool {
    let e = err.to_ascii_lowercase();
    e.contains("not supported")
        || e.contains("not found")
        || e.contains("abi mismatch")
        || e.contains("startup gate failed")
        || e.contains("manifest")
}

fn rc_param(msg: &str, code: i32) -> i32 {
    set_last_error(msg);
    code
}

fn rc_unsupported(msg: &str) -> i32 {
    set_last_error(msg);
    RC_UNSUPPORTED
}

fn rc_runtime(msg: &str) -> i32 {
    set_last_error(msg);
    RC_RUNTIME
}

unsafe fn read_slice<'a>(ptr: *const u8, len: usize, field: &str) -> Result<&'a [u8], i32> {
    if ptr.is_null() {
        if len == 0 {
            return Ok(&[]);
        }
        return Err(rc_param(&format!("{field} is null"), RC_PARAM_NULL));
    }
    Ok(slice::from_raw_parts(ptr, len))
}

fn parse_amount_u128(value: &AmountField) -> Result<u128, String> {
    match value {
        AmountField::Num(x) => Ok(*x as u128),
        AmountField::Str(text) => {
            let t = text.trim();
            if let Some(hex) = t.strip_prefix("0x") {
                u128::from_str_radix(hex, 16).map_err(|e| e.to_string())
            } else {
                t.parse::<u128>().map_err(|e| e.to_string())
            }
        }
    }
}

fn decode_base64(input: &str, field: &str) -> Result<Vec<u8>, String> {
    BASE64_STANDARD
        .decode(input)
        .map_err(|e| format!("decode base64 failed ({field}): {e}"))
}

unsafe fn write_allocated_bytes(
    bytes: Vec<u8>,
    out_ptr: *mut *mut u8,
    out_len: *mut usize,
) -> Result<(), i32> {
    if out_ptr.is_null() || out_len.is_null() {
        return Err(rc_param("output pointer is null", RC_PARAM_NULL));
    }
    if bytes.is_empty() {
        *out_ptr = ptr::null_mut();
        *out_len = 0;
        return Ok(());
    }
    let mut boxed = bytes.into_boxed_slice();
    *out_len = boxed.len();
    *out_ptr = boxed.as_mut_ptr();
    std::mem::forget(boxed);
    Ok(())
}

#[no_mangle]
pub extern "C" fn aoem_lite_abi_version() -> u32 {
    ABI_V1
}

#[no_mangle]
pub extern "C" fn aoem_lite_version_string() -> *const c_char {
    VERSION_STRING.get_or_init(detect_version_string).as_ptr()
}

#[no_mangle]
pub extern "C" fn aoem_lite_capabilities_json() -> *const c_char {
    CAPABILITIES_JSON
        .get_or_init(detect_capabilities_json)
        .as_ptr()
}

#[no_mangle]
pub extern "C" fn aoem_lite_global_init() -> i32 {
    match with_dynlib(|_| Ok(())) {
        Ok(_) => {
            clear_last_error();
            RC_OK
        }
        Err(err) => {
            if is_unsupported_error(&err) {
                rc_unsupported(&err)
            } else {
                rc_runtime(&err)
            }
        }
    }
}

#[no_mangle]
/// # Safety
///
/// `ptr` must be a pointer previously returned by this library through
/// allocation-returning APIs, and `len` must match the allocated length.
pub unsafe extern "C" fn aoem_lite_free(ptr: *mut u8, len: usize) {
    if ptr.is_null() {
        return;
    }
    let _ = Vec::from_raw_parts(ptr, len, len);
}

#[no_mangle]
pub extern "C" fn aoem_lite_create() -> *mut c_void {
    let now_ms = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0);
    let ctx = LiteCtx {
        created_at_ms: now_ms,
    };
    Box::into_raw(Box::new(ctx)) as *mut c_void
}

#[no_mangle]
/// # Safety
///
/// `ctx` must be a pointer previously returned by `aoem_lite_create` and must
/// not be used after this function returns.
pub unsafe extern "C" fn aoem_lite_destroy(ctx: *mut c_void) {
    if ctx.is_null() {
        return;
    }
    let _ = Box::from_raw(ctx as *mut LiteCtx);
}

#[no_mangle]
pub extern "C" fn aoem_lite_last_error(_ctx: *mut c_void) -> *const c_char {
    last_error_ptr()
}

#[no_mangle]
pub extern "C" fn aoem_lite_recommend_parallelism(
    txs: u64,
    batch: u32,
    key_space: u64,
    rw_ratio: f64,
) -> u32 {
    let hint = aoem_bindings::AoemHostHint {
        txs,
        batch,
        key_space,
        rw: rw_ratio.clamp(0.0, 1.0),
    };
    let decision =
        match with_dynlib(|dynlib| Ok(aoem_bindings::recommend_threads_from_aoem(dynlib, &hint))) {
            Ok(d) => d,
            Err(_) => aoem_bindings::recommend_threads_auto(&hint),
        };
    u32::try_from(decision.recommended_threads).unwrap_or(u32::MAX)
}

#[no_mangle]
/// # Safety
///
/// `input_ptr` must reference `input_len` readable bytes when non-null with
/// non-zero length, and `out32` must point to at least 32 writable bytes.
pub unsafe extern "C" fn aoem_lite_sha256_v1(
    input_ptr: *const u8,
    input_len: usize,
    out32: *mut u8,
) -> i32 {
    if out32.is_null() {
        return rc_param("out32 is null", RC_PARAM_NULL);
    }
    let input = match read_slice(input_ptr, input_len, "input") {
        Ok(x) => x,
        Err(code) => return code,
    };
    let digest = match aoem_bindings::sha256_v1_auto(input) {
        Ok(Some(x)) => x,
        Ok(None) => {
            let mut h = sha2::Sha256::new();
            h.update(input);
            let out: [u8; 32] = h.finalize().into();
            out
        }
        Err(err) => return rc_runtime(&err.to_string()),
    };
    ptr::copy_nonoverlapping(digest.as_ptr(), out32, 32);
    clear_last_error();
    RC_OK
}

#[no_mangle]
/// # Safety
///
/// `input_ptr` must reference `input_len` readable bytes when non-null with
/// non-zero length, and `out32` must point to at least 32 writable bytes.
pub unsafe extern "C" fn aoem_lite_keccak256_v1(
    input_ptr: *const u8,
    input_len: usize,
    out32: *mut u8,
) -> i32 {
    if out32.is_null() {
        return rc_param("out32 is null", RC_PARAM_NULL);
    }
    let input = match read_slice(input_ptr, input_len, "input") {
        Ok(x) => x,
        Err(code) => return code,
    };
    let digest = match aoem_bindings::keccak256_v1_auto(input) {
        Ok(Some(x)) => x,
        Ok(None) => {
            let mut h = sha3::Keccak256::new();
            h.update(input);
            let out: [u8; 32] = h.finalize().into();
            out
        }
        Err(err) => return rc_runtime(&err.to_string()),
    };
    ptr::copy_nonoverlapping(digest.as_ptr(), out32, 32);
    clear_last_error();
    RC_OK
}

#[no_mangle]
/// # Safety
///
/// Input pointers must reference valid readable buffers according to their
/// lengths. `out_ok` must be a valid writable pointer to a `u32`.
pub unsafe extern "C" fn aoem_lite_ed25519_verify_v1(
    pk_ptr: *const u8,
    pk_len: usize,
    msg_ptr: *const u8,
    msg_len: usize,
    sig_ptr: *const u8,
    sig_len: usize,
    out_ok: *mut u32,
) -> i32 {
    if out_ok.is_null() {
        return rc_param("out_ok is null", RC_PARAM_NULL);
    }
    let pk = match read_slice(pk_ptr, pk_len, "pk") {
        Ok(x) => x,
        Err(code) => return code,
    };
    let msg = match read_slice(msg_ptr, msg_len, "msg") {
        Ok(x) => x,
        Err(code) => return code,
    };
    let sig = match read_slice(sig_ptr, sig_len, "sig") {
        Ok(x) => x,
        Err(code) => return code,
    };
    match aoem_bindings::ed25519_verify_v1_auto(pk, msg, sig) {
        Ok(Some(ok)) => {
            *out_ok = if ok { 1 } else { 0 };
            clear_last_error();
            RC_OK
        }
        Ok(None) => rc_unsupported("aoem ed25519 verify unavailable"),
        Err(err) => rc_runtime(&err.to_string()),
    }
}

#[no_mangle]
/// # Safety
///
/// Input pointers must reference valid readable buffers according to their
/// lengths. `out_ok` must be a valid writable pointer to a `u32`.
pub unsafe extern "C" fn aoem_lite_secp256k1_verify_v1(
    msg32_ptr: *const u8,
    msg32_len: usize,
    sig65_ptr: *const u8,
    sig65_len: usize,
    pk_ptr: *const u8,
    pk_len: usize,
    out_ok: *mut u32,
) -> i32 {
    if out_ok.is_null() {
        return rc_param("out_ok is null", RC_PARAM_NULL);
    }
    if msg32_len != 32 || sig65_len != 65 {
        return rc_param("invalid secp256k1 input length", RC_PARAM_INVALID);
    }
    let msg32 = match read_slice(msg32_ptr, msg32_len, "msg32") {
        Ok(x) => x,
        Err(code) => return code,
    };
    let sig65 = match read_slice(sig65_ptr, sig65_len, "sig65") {
        Ok(x) => x,
        Err(code) => return code,
    };
    let pk = match read_slice(pk_ptr, pk_len, "pk") {
        Ok(x) => x,
        Err(code) => return code,
    };
    match aoem_bindings::secp256k1_verify_v1_auto(msg32, sig65, pk) {
        Ok(Some(ok)) => {
            *out_ok = if ok { 1 } else { 0 };
            clear_last_error();
            RC_OK
        }
        Ok(None) => rc_unsupported("aoem secp256k1 verify unavailable"),
        Err(err) => rc_runtime(&err.to_string()),
    }
}

#[no_mangle]
/// # Safety
///
/// Output pointers (`out_pk`, `out_pk_len`, `out_sk`, `out_sk_len`) must be
/// valid writable pointers. Returned buffers must be released via
/// `aoem_lite_free`.
pub unsafe extern "C" fn aoem_lite_mldsa_keygen_v1(
    level: u32,
    out_pk: *mut *mut u8,
    out_pk_len: *mut usize,
    out_sk: *mut *mut u8,
    out_sk_len: *mut usize,
) -> i32 {
    if out_pk.is_null() || out_pk_len.is_null() || out_sk.is_null() || out_sk_len.is_null() {
        return rc_param("mldsa output pointer is null", RC_PARAM_NULL);
    }
    match aoem_bindings::mldsa_keygen_v1_auto(level) {
        Ok(Some((pk, sk))) => {
            if let Err(code) = write_allocated_bytes(pk, out_pk, out_pk_len) {
                return code;
            }
            if let Err(code) = write_allocated_bytes(sk, out_sk, out_sk_len) {
                return code;
            }
            clear_last_error();
            RC_OK
        }
        Ok(None) => rc_unsupported("aoem mldsa keygen unavailable"),
        Err(err) => rc_runtime(&err.to_string()),
    }
}

#[no_mangle]
/// # Safety
///
/// `sk_ptr` and `msg_ptr` must reference valid readable buffers according to
/// their lengths. `out_sig` and `out_sig_len` must be valid writable pointers.
/// Returned buffers must be released via `aoem_lite_free`.
pub unsafe extern "C" fn aoem_lite_mldsa_sign_v1(
    level: u32,
    sk_ptr: *const u8,
    sk_len: usize,
    msg_ptr: *const u8,
    msg_len: usize,
    out_sig: *mut *mut u8,
    out_sig_len: *mut usize,
) -> i32 {
    if out_sig.is_null() || out_sig_len.is_null() {
        return rc_param("out_sig pointer is null", RC_PARAM_NULL);
    }
    let sk = match read_slice(sk_ptr, sk_len, "sk") {
        Ok(x) => x,
        Err(code) => return code,
    };
    let msg = match read_slice(msg_ptr, msg_len, "msg") {
        Ok(x) => x,
        Err(code) => return code,
    };
    match aoem_bindings::mldsa_sign_v1_auto(level, sk, msg) {
        Ok(Some(sig)) => {
            if let Err(code) = write_allocated_bytes(sig, out_sig, out_sig_len) {
                return code;
            }
            clear_last_error();
            RC_OK
        }
        Ok(None) => rc_unsupported("aoem mldsa sign unavailable"),
        Err(err) => rc_runtime(&err.to_string()),
    }
}

#[no_mangle]
/// # Safety
///
/// Input pointers must reference valid readable buffers according to their
/// lengths. `out_ok` must be a valid writable pointer to a `u32`.
pub unsafe extern "C" fn aoem_lite_mldsa_verify_v1(
    level: u32,
    pk_ptr: *const u8,
    pk_len: usize,
    msg_ptr: *const u8,
    msg_len: usize,
    sig_ptr: *const u8,
    sig_len: usize,
    out_ok: *mut u32,
) -> i32 {
    if out_ok.is_null() {
        return rc_param("out_ok is null", RC_PARAM_NULL);
    }
    let pk = match read_slice(pk_ptr, pk_len, "pk") {
        Ok(x) => x,
        Err(code) => return code,
    };
    let msg = match read_slice(msg_ptr, msg_len, "msg") {
        Ok(x) => x,
        Err(code) => return code,
    };
    let sig = match read_slice(sig_ptr, sig_len, "sig") {
        Ok(x) => x,
        Err(code) => return code,
    };
    match aoem_bindings::mldsa_verify_v1_auto(level, pk, msg, sig) {
        Ok(Some(ok)) => {
            *out_ok = if ok { 1 } else { 0 };
            clear_last_error();
            RC_OK
        }
        Ok(None) => rc_unsupported("aoem mldsa verify unavailable"),
        Err(err) => rc_runtime(&err.to_string()),
    }
}

#[no_mangle]
/// # Safety
///
/// `batch_wire_ptr` must reference `batch_wire_len` readable bytes. Output
/// pointers (`out_flags`, `out_flags_len`, `out_ok`) must be valid writable
/// pointers. Returned `out_flags` buffer must be released via `aoem_lite_free`.
pub unsafe extern "C" fn aoem_lite_ring_signature_verify_batch_v1(
    batch_wire_ptr: *const u8,
    batch_wire_len: usize,
    out_flags: *mut *mut u8,
    out_flags_len: *mut usize,
    out_ok: *mut u32,
) -> i32 {
    if out_ok.is_null() || out_flags.is_null() || out_flags_len.is_null() {
        return rc_param("output pointer is null", RC_PARAM_NULL);
    }
    let wire = match read_slice(batch_wire_ptr, batch_wire_len, "batch_wire") {
        Ok(x) => x,
        Err(code) => return code,
    };
    let items: Vec<RingVerifyBatchItem> = match serde_json::from_slice(wire) {
        Ok(x) => x,
        Err(err) => {
            return rc_param(
                &format!("invalid ring batch wire: {}", err),
                RC_PARAM_INVALID,
            )
        }
    };
    let result = with_dynlib(|dynlib| {
        if !dynlib.supports_ring_signature_verify() {
            return Err("aoem ring signature verify unavailable".to_string());
        }
        let mut flags = Vec::with_capacity(items.len());
        let mut all_ok = true;
        for item in &items {
            let sig_json = decode_base64(&item.signature_json_base64, "signatureJsonBase64")?;
            let message = decode_base64(&item.message_base64, "messageBase64")?;
            let amount = parse_amount_u128(&item.amount)?;
            let ok = dynlib
                .ring_signature_verify_web30_v1(&sig_json, &message, amount)
                .map_err(|e| e.to_string())?;
            flags.push(if ok { 1 } else { 0 });
            if !ok {
                all_ok = false;
            }
        }
        Ok((flags, all_ok))
    });
    match result {
        Ok((flags, all_ok)) => {
            if let Err(code) = write_allocated_bytes(flags, out_flags, out_flags_len) {
                return code;
            }
            *out_ok = if all_ok { 1 } else { 0 };
            clear_last_error();
            RC_OK
        }
        Err(err) => {
            if is_unsupported_error(&err) {
                rc_unsupported(&err)
            } else {
                rc_runtime(&err)
            }
        }
    }
}

#[no_mangle]
/// # Safety
///
/// `batch_wire_ptr` must reference `batch_wire_len` readable bytes. Output
/// pointers (`out_flags`, `out_flags_len`, `out_ok`) must be valid writable
/// pointers. Returned `out_flags` buffer must be released via `aoem_lite_free`.
pub unsafe extern "C" fn aoem_lite_bulletproof_verify_batch_v1(
    batch_wire_ptr: *const u8,
    batch_wire_len: usize,
    out_flags: *mut *mut u8,
    out_flags_len: *mut usize,
    out_ok: *mut u32,
) -> i32 {
    if out_ok.is_null() || out_flags.is_null() || out_flags_len.is_null() {
        return rc_param("output pointer is null", RC_PARAM_NULL);
    }
    let wire = match read_slice(batch_wire_ptr, batch_wire_len, "batch_wire") {
        Ok(x) => x,
        Err(code) => return code,
    };
    let items: Vec<BulletproofVerifyBatchItem> = match serde_json::from_slice(wire) {
        Ok(x) => x,
        Err(err) => {
            return rc_param(
                &format!("invalid bulletproof batch wire: {}", err),
                RC_PARAM_INVALID,
            )
        }
    };
    let mut flags = Vec::with_capacity(items.len());
    let mut all_ok = true;
    for item in &items {
        let commitment = match decode_base64(&item.commitment_base64, "commitmentBase64") {
            Ok(x) => x,
            Err(err) => return rc_param(&err, RC_PARAM_INVALID),
        };
        let proof = match decode_base64(&item.proof_base64, "proofBase64") {
            Ok(x) => x,
            Err(err) => return rc_param(&err, RC_PARAM_INVALID),
        };
        match aoem_bindings::bulletproof_verify_v1_auto(&commitment, &proof, item.bits) {
            Ok(Some(ok)) => {
                flags.push(if ok { 1 } else { 0 });
                if !ok {
                    all_ok = false;
                }
            }
            Ok(None) => return rc_unsupported("aoem bulletproof verify unavailable"),
            Err(err) => return rc_runtime(&err.to_string()),
        }
    }
    if let Err(code) = write_allocated_bytes(flags, out_flags, out_flags_len) {
        return code;
    }
    *out_ok = if all_ok { 1 } else { 0 };
    clear_last_error();
    RC_OK
}

#[no_mangle]
/// # Safety
///
/// `batch_wire_ptr` must reference `batch_wire_len` readable bytes. Output
/// pointers (`out_flags`, `out_flags_len`, `out_ok`) must be valid writable
/// pointers. Returned `out_flags` buffer must be released via `aoem_lite_free`.
pub unsafe extern "C" fn aoem_lite_ringct_verify_batch_v1(
    batch_wire_ptr: *const u8,
    batch_wire_len: usize,
    out_flags: *mut *mut u8,
    out_flags_len: *mut usize,
    out_ok: *mut u32,
) -> i32 {
    if out_ok.is_null() || out_flags.is_null() || out_flags_len.is_null() {
        return rc_param("output pointer is null", RC_PARAM_NULL);
    }
    let wire = match read_slice(batch_wire_ptr, batch_wire_len, "batch_wire") {
        Ok(x) => x,
        Err(code) => return code,
    };
    let items: Vec<RingctVerifyBatchItem> = match serde_json::from_slice(wire) {
        Ok(x) => x,
        Err(err) => {
            return rc_param(
                &format!("invalid ringct batch wire: {}", err),
                RC_PARAM_INVALID,
            )
        }
    };
    let mut flags = Vec::with_capacity(items.len());
    let mut all_ok = true;
    for item in &items {
        let payload = match decode_base64(&item.tx_payload_base64, "txPayloadBase64") {
            Ok(x) => x,
            Err(err) => return rc_param(&err, RC_PARAM_INVALID),
        };
        match aoem_bindings::ringct_verify_v1_auto(&payload, item.tx_encoding) {
            Ok(Some(ok)) => {
                flags.push(if ok { 1 } else { 0 });
                if !ok {
                    all_ok = false;
                }
            }
            Ok(None) => return rc_unsupported("aoem ringct verify unavailable"),
            Err(err) => return rc_runtime(&err.to_string()),
        }
    }
    if let Err(code) = write_allocated_bytes(flags, out_flags, out_flags_len) {
        return code;
    }
    *out_ok = if all_ok { 1 } else { 0 };
    clear_last_error();
    RC_OK
}
