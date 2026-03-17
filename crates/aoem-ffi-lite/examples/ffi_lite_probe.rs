use libloading::Library;
use std::env;
use std::ffi::CStr;
use std::os::raw::c_char;
use std::path::PathBuf;

type Result<T> = std::result::Result<T, Box<dyn std::error::Error>>;

type AoemLiteAbiVersion = unsafe extern "C" fn() -> u32;
type AoemLiteVersionString = unsafe extern "C" fn() -> *const c_char;
type AoemLiteCapabilitiesJson = unsafe extern "C" fn() -> *const c_char;
type AoemLiteGlobalInit = unsafe extern "C" fn() -> i32;
type AoemLiteRecommendParallelism = unsafe extern "C" fn(u64, u32, u64, f64) -> u32;

fn local_lite_library_path() -> PathBuf {
    #[cfg(target_os = "windows")]
    let name = "aoem_ffi_lite.dll";
    #[cfg(target_os = "linux")]
    let name = "libaoem_ffi_lite.so";
    #[cfg(target_os = "macos")]
    let name = "libaoem_ffi_lite.dylib";

    let profile = if cfg!(debug_assertions) {
        "debug"
    } else {
        "release"
    };
    if let Ok(target_dir) = env::var("CARGO_TARGET_DIR") {
        return PathBuf::from(target_dir).join(profile).join(name);
    }
    if let Some(target_dir) = cargo_target_dir_from_metadata() {
        return target_dir.join(profile).join(name);
    }
    let manifest = PathBuf::from(env!("CARGO_MANIFEST_DIR"));
    manifest
        .join("..")
        .join("..")
        .join("target")
        .join(profile)
        .join(name)
}

fn cargo_target_dir_from_metadata() -> Option<PathBuf> {
    let output = std::process::Command::new("cargo")
        .args(["metadata", "--format-version", "1", "--no-deps"])
        .output()
        .ok()?;
    if !output.status.success() {
        return None;
    }
    let value: serde_json::Value = serde_json::from_slice(&output.stdout).ok()?;
    value
        .get("target_directory")
        .and_then(|v| v.as_str())
        .map(PathBuf::from)
}

fn main() -> Result<()> {
    let path = env::args()
        .nth(1)
        .map(PathBuf::from)
        .unwrap_or_else(local_lite_library_path);
    // Safety: local probe loads the just-built ffi-lite library from workspace target dir.
    let lib = unsafe { Library::new(&path) }
        .map_err(|e| format!("load ffi lite library failed: {}: {}", path.display(), e))?;

    // Safety: symbol types match ffi-lite exports.
    let abi: AoemLiteAbiVersion =
        unsafe { *lib.get::<AoemLiteAbiVersion>(b"aoem_lite_abi_version")? };
    // Safety: symbol types match ffi-lite exports.
    let version: AoemLiteVersionString =
        unsafe { *lib.get::<AoemLiteVersionString>(b"aoem_lite_version_string")? };
    // Safety: symbol types match ffi-lite exports.
    let caps: AoemLiteCapabilitiesJson =
        unsafe { *lib.get::<AoemLiteCapabilitiesJson>(b"aoem_lite_capabilities_json")? };
    // Safety: symbol types match ffi-lite exports.
    let global_init: AoemLiteGlobalInit =
        unsafe { *lib.get::<AoemLiteGlobalInit>(b"aoem_lite_global_init")? };
    // Safety: symbol types match ffi-lite exports.
    let recommend: AoemLiteRecommendParallelism =
        unsafe { *lib.get::<AoemLiteRecommendParallelism>(b"aoem_lite_recommend_parallelism")? };

    let abi_v = unsafe { abi() };
    let init_rc = unsafe { global_init() };
    let rec = unsafe { recommend(1_000_000, 512, 4096, 0.2) };
    let version_ptr = unsafe { version() };
    let caps_ptr = unsafe { caps() };
    let version_text = if version_ptr.is_null() {
        "<null>".to_string()
    } else {
        unsafe { CStr::from_ptr(version_ptr) }
            .to_string_lossy()
            .to_string()
    };
    let caps_text = if caps_ptr.is_null() {
        "<null>".to_string()
    } else {
        unsafe { CStr::from_ptr(caps_ptr) }
            .to_string_lossy()
            .to_string()
    };

    println!("abi_version={}", abi_v);
    println!("global_init_rc={}", init_rc);
    println!("recommended_parallelism={}", rec);
    println!("version={}", version_text);
    println!("capabilities={}", caps_text);

    Ok(())
}
