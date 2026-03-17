param(
  [ValidateSet("debug", "release")]
  [string]$Profile = "release",
  [string[]]$Targets = @()
)

$ErrorActionPreference = "Stop"

$workspace = Split-Path -Parent $PSScriptRoot
Set-Location $workspace

if ($Targets.Count -eq 0) {
  cargo build -p aoem-ffi-lite $(if ($Profile -eq "release") { "--release" })
} else {
  foreach ($t in $Targets) {
    cargo build -p aoem-ffi-lite --target $t $(if ($Profile -eq "release") { "--release" })
  }
}

$metadataJson = cargo metadata --format-version 1 --no-deps | Out-String
$metadata = $metadataJson | ConvertFrom-Json
$targetDir = [string]$metadata.target_directory
if ([string]::IsNullOrWhiteSpace($targetDir)) {
  $targetDir = Join-Path $workspace "target"
}

$outDir = Join-Path $workspace "artifacts\aoem-ffi-lite\$Profile"
New-Item -ItemType Directory -Force -Path $outDir | Out-Null

if ($Targets.Count -eq 0) {
  $src = Join-Path $targetDir "$Profile\aoem_ffi_lite.dll"
  if (Test-Path $src) {
    Copy-Item $src (Join-Path $outDir "aoem_ffi_lite.dll") -Force
  }
} else {
  foreach ($t in $Targets) {
    $src = Join-Path $targetDir "$t\$Profile\aoem_ffi_lite.dll"
    if (Test-Path $src) {
      $targetOut = Join-Path $outDir $t
      New-Item -ItemType Directory -Force -Path $targetOut | Out-Null
      Copy-Item $src (Join-Path $targetOut "aoem_ffi_lite.dll") -Force
    }
  }
}

Write-Host "AOEM FFI Lite build finished. artifacts: $outDir"
