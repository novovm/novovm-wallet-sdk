#!/usr/bin/env bash
set -euo pipefail

PROFILE="${1:-release}"
shift || true
TARGETS=("$@")

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

if [[ "${#TARGETS[@]}" -eq 0 ]]; then
  if [[ "$PROFILE" == "release" ]]; then
    cargo build -p aoem-ffi-lite --release
  else
    cargo build -p aoem-ffi-lite
  fi
else
  for t in "${TARGETS[@]}"; do
    if [[ "$PROFILE" == "release" ]]; then
      cargo build -p aoem-ffi-lite --target "$t" --release
    else
      cargo build -p aoem-ffi-lite --target "$t"
    fi
  done
fi

TARGET_DIR="$(cargo metadata --format-version 1 --no-deps | sed -n 's/.*"target_directory":"\([^"]*\)".*/\1/p' | head -n1)"
if [[ -z "$TARGET_DIR" ]]; then
  TARGET_DIR="$ROOT/target"
fi

OUT="$ROOT/artifacts/aoem-ffi-lite/$PROFILE"
mkdir -p "$OUT"

copy_if_exists() {
  local src="$1"
  local dst="$2"
  if [[ -f "$src" ]]; then
    mkdir -p "$(dirname "$dst")"
    cp -f "$src" "$dst"
  fi
}

if [[ "${#TARGETS[@]}" -eq 0 ]]; then
  copy_if_exists "$TARGET_DIR/$PROFILE/libaoem_ffi_lite.so" "$OUT/libaoem_ffi_lite.so"
  copy_if_exists "$TARGET_DIR/$PROFILE/libaoem_ffi_lite.dylib" "$OUT/libaoem_ffi_lite.dylib"
  copy_if_exists "$TARGET_DIR/$PROFILE/aoem_ffi_lite.dll" "$OUT/aoem_ffi_lite.dll"
else
  for t in "${TARGETS[@]}"; do
    copy_if_exists "$TARGET_DIR/$t/$PROFILE/libaoem_ffi_lite.so" "$OUT/$t/libaoem_ffi_lite.so"
    copy_if_exists "$TARGET_DIR/$t/$PROFILE/libaoem_ffi_lite.dylib" "$OUT/$t/libaoem_ffi_lite.dylib"
    copy_if_exists "$TARGET_DIR/$t/$PROFILE/aoem_ffi_lite.dll" "$OUT/$t/aoem_ffi_lite.dll"
  done
fi

echo "AOEM FFI Lite build finished: $OUT"
