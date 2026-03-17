param(
  [string]$Root = "."
)

$ErrorActionPreference = "Stop"

$docsRoot = Join-Path $Root "docs"
$apiRefPath = Join-Path $docsRoot "NOVOVM-WALLET-SDK-API-REFERENCE-2026-03-17.md"
$typesPath = Join-Path $Root "packages/sdk-ts/src/types.ts"
$dictRoot = Join-Path $docsRoot "API-DICTIONARY"

$categoryOrder = @(
  "00-core-client",
  "01-domain-discovery",
  "02-evm-plugin",
  "03-web300-dao",
  "04-web300-dex-price",
  "05-wallet-transfer",
  "06-external-chain",
  "07-upgrade",
  "08-uca-persona",
  "09-key-management",
  "10-user-identity",
  "11-local-privacy-zk"
)

$categoryTitles = @{
  "00-core-client" = "Core Client and Base Calls"
  "01-domain-discovery" = "Domain Discovery"
  "02-evm-plugin" = "EVM Plugin Quick Methods"
  "03-web300-dao" = "WEB300 DAO"
  "04-web300-dex-price" = "WEB300 DEX and Dual-Track Price"
  "05-wallet-transfer" = "Unified Asset and Transfer"
  "06-external-chain" = "External Chain Tooling"
  "07-upgrade" = "Core Upgrade"
  "08-uca-persona" = "UCA and Persona Graph"
  "09-key-management" = "Key Management"
  "10-user-identity" = "User Identity"
  "11-local-privacy-zk" = "Local Privacy and ZK"
}

$fieldRules = @{
  "connector" = "Allowed: evm / btc / solana / ton / tron."
  "domain" = "Allowed: novovm_mainnet / evm_plugin / external_chain."
  "chain" = "Chain identifier string. Example: mainnet / 1 / bitcoin-mainnet."
  "standard" = "Allowed: web30 / web3001 / web3002 / native / erc20 / erc721 / erc1155."
  "assetId" = "Asset identifier string. Example: NOVO / USDT / BTC."
  "amount" = "String in smallest unit, integer semantics only."
  "from" = "Sender address."
  "to" = "Recipient address."
  "owner" = "Asset owner address."
  "walletAddress" = "Wallet address."
  "txHash" = "Transaction hash."
  "signedPayload" = "Signed payload. EVM usually raw tx, BTC usually raw tx hex."
  "unsignedPayload" = "Unsigned payload."
  "signIntentId" = "Sign intent id."
  "method" = "RPC method name."
  "params" = "RPC params object or array."
  "requests" = "Batch request array."
  "waitForFinal" = "Boolean. Poll for final status."
  "signerMode" = "Allowed: airgap_qr / usb_c / local."
  "password" = "Required in local mode for key/local-security operations."
  "proofType" = "Allowed: bulletproof / groth16 / ringct."
  "kycMode" = "Allowed: none / basic / enhanced."
  "channel" = "Allowed: stable / beta / canary."
  "ucaId" = "Unified account id."
  "userId" = "User id."
  "proposalId" = "Proposal id."
  "poolId" = "Pool id."
  "tokenIn" = "Input token id."
  "tokenOut" = "Output token id."
  "symbolOrPair" = "Single symbol or pair, e.g. BTC/USDT."
  "signedIntent" = "Signed intent object or encoded string."
  "broadcast" = "Boolean broadcast flag."
  "packageNames" = "Package name list."
  "offlineBundlePath" = "Offline bundle path."
  "keyId" = "Key id."
  "oldPassword" = "Old password."
  "newPassword" = "New password."
  "dataId" = "Local data id."
  "plainText" = "Plaintext content."
  "cipherText" = "Ciphertext content."
  "nonce" = "Nonce."
  "proofBundle" = "ZK proof bundle."
  "includeDomains" = "Domain list filter for portfolio."
  "resolver" = "Policy resolver function."
  "transport" = "In-process RPC transport."
  "router" = "External asset router."
  "mgr" = "Manager instance."
  "options" = "Client options."
  "input" = "Composite input object."
}

$errorCatalog = [ordered]@{
  "INVALID_PARAMS" = [ordered]@{
    Meaning = "Parameter validation failed"
    Trigger = "Missing required fields, invalid types, invalid values"
    Advice = "Validate against method field rules"
  }
  "RPC_TIMEOUT" = [ordered]@{
    Meaning = "RPC timeout"
    Trigger = "Upstream timeout or network issue"
    Advice = "Retry or increase timeout"
  }
  "UPSTREAM_RPC_ERROR" = [ordered]@{
    Meaning = "Upstream RPC returned error"
    Trigger = "Node-side business or execution failure"
    Advice = "Inspect upstream error payload and fix request"
  }
  "CIRCUIT_OPEN" = [ordered]@{
    Meaning = "Client circuit breaker is open"
    Trigger = "Consecutive failures reached threshold"
    Advice = "Wait for open-window or switch endpoint"
  }
  "UNSUPPORTED_CONNECTOR" = [ordered]@{
    Meaning = "Unsupported external connector"
    Trigger = "Unknown connector value"
    Advice = "Use evm/btc/solana/ton/tron"
  }
  "INSUFFICIENT_BALANCE" = [ordered]@{
    Meaning = "Insufficient balance"
    Trigger = "Requested amount exceeds available balance"
    Advice = "Reduce amount or refill balance"
  }
  "SIGNATURE_INVALID" = [ordered]@{
    Meaning = "Invalid signature"
    Trigger = "Signed payload does not verify"
    Advice = "Check signer path and signing key"
  }
  "INTERNAL_ERROR" = [ordered]@{
    Meaning = "Internal SDK/runtime error"
    Trigger = "Unhandled internal failure"
    Advice = "Collect context and retry, then upgrade/report if persistent"
  }
}

function Normalize-Cell {
  param([string]$text)
  if (-not $text) { return "" }
  $t = $text.Trim()
  $t = $t -replace "`r", ""
  $t = $t -replace "`n", " "
  $t = $t -replace "\s+", " "
  return $t.Trim()
}

function Remove-MdTicks {
  param([string]$text)
  if ($null -eq $text) { return "" }
  return $text.Replace([string][char]96, "")
}

function Split-MarkdownRow {
  param([string]$line)
  return [regex]::Split($line, '(?<!\\)\|')
}

function Get-MethodId {
  param([string]$signature)
  $s = Remove-MdTicks (Normalize-Cell $signature)
  if ($s.StartsWith("new ")) {
    $rest = $s.Substring(4)
    $name = ($rest -split '\(')[0]
    return ("new" + ($name -replace "\s+", ""))
  }
  $namePart = ($s -split '\(')[0]
  $namePart = $namePart -replace "\s+", ""
  if (-not $namePart) {
    $namePart = $s -replace "[^a-zA-Z0-9]+", ""
  }
  return $namePart
}

function Get-ParamNamesFromSignature {
  param([string]$signature)
  $s = Remove-MdTicks (Normalize-Cell $signature)
  if ($s -notmatch '\((.*)\)') { return @() }
  $inside = $Matches[1].Trim()
  if (-not $inside) { return @() }
  $parts = $inside -split ","
  $names = @()
  foreach ($part in $parts) {
    $p = $part.Trim()
    if (-not $p) { continue }
    $p = ($p -split ":")[0].Trim()
    if ($p -match "^[a-zA-Z_][a-zA-Z0-9_]*\??$") {
      $names += $p
    }
  }
  return $names
}

function Get-FieldsFromSpec {
  param([string]$spec)
  $s = Remove-MdTicks (Normalize-Cell $spec)
  if (-not $s) { return @() }
  $matches = [regex]::Matches($s, "\b[a-z][a-zA-Z0-9_]*\??\b")
  $stop = @(
    "string","unknown","void","promise","array","none","same","as","above","one","call","result","composed","batch","passthrough","true","false","undefined","object"
  )
  $out = @()
  foreach ($m in $matches) {
    $v = $m.Value
    $k = $v.TrimEnd('?').ToLowerInvariant()
    if ($stop -contains $k) { continue }
    if ($out -notcontains $v) { $out += $v }
  }
  return $out
}

function Get-Rule {
  param([string]$field)
  $f = $field.Trim()
  if ($fieldRules.ContainsKey($f)) { return $fieldRules[$f] }
  $f2 = $f.TrimEnd('?')
  if ($fieldRules.ContainsKey($f2)) { return $fieldRules[$f2] }
  return "See [FIELD-DICTIONARY](../FIELD-DICTIONARY.md)."
}

function Parse-TypeInterfaces {
  param([string]$typesFile)
  $lines = Get-Content $typesFile
  $interfaces = @{}
  $current = $null
  $depth = 0

  foreach ($line in $lines) {
    if (-not $current) {
      if ($line -match "^export interface\s+([A-Za-z0-9_]+)\s*\{") {
        $current = $Matches[1]
        $interfaces[$current] = @()
        $depth = 1
      }
      continue
    }

    $open = ([regex]::Matches($line, '\{')).Count
    $close = ([regex]::Matches($line, '\}')).Count

    if ($depth -eq 1) {
      if ($line -match "^\s*([A-Za-z0-9_]+\??):\s*([^;]+);") {
        $name = $Matches[1]
        $type = ($Matches[2] -replace "\s+", " ").Trim()
        $interfaces[$current] += [PSCustomObject]@{ Name = $name; Type = $type }
      } elseif ($line -match "^\s*([A-Za-z0-9_]+\??):\s*\{") {
        $name = $Matches[1]
        $interfaces[$current] += [PSCustomObject]@{ Name = $name; Type = "object" }
      }
    }

    $depth += $open
    $depth -= $close
    if ($depth -le 0) {
      $current = $null
      $depth = 0
    }
  }
  return $interfaces
}

function Get-ExampleValue {
  param([string]$fieldName)
  $k = $fieldName.Trim().TrimEnd('?').ToLowerInvariant()
  switch ($k) {
    "connector" { return "btc" }
    "domain" { return "external_chain" }
    "chain" { return "bitcoin-mainnet" }
    "standard" { return "native" }
    "assetid" { return "BTC" }
    "amount" { return "546" }
    "from" { return "bc1qfromexample0000000000000000000000000000" }
    "to" { return "bc1qtoexample000000000000000000000000000000" }
    "owner" { return "bc1qownerexample000000000000000000000000000" }
    "walletaddress" { return "0x2222222222222222222222222222222222222222" }
    "txhash" { return "0xabc123abc123abc123abc123abc123abc123abc123abc123abc123abc123abcd" }
    "signedpayload" { return "020000000001..." }
    "unsignedpayload" { return "cHNidP8BA..." }
    "signintentid" { return "intent_20260317_0001" }
    "method" { return "eth_chainId" }
    "params" { return @() }
    "requests" { return @(@{ method = "eth_chainId"; params = @() }) }
    "waitforfinal" { return $true }
    "signermode" { return "usb_c" }
    "password" { return "Passw0rd!Example" }
    "channel" { return "stable" }
    "ucaid" { return "uca_20260317_demo" }
    "userid" { return "user_20260317_demo" }
    "proposalid" { return "proposal_001" }
    "poolid" { return "pool_btc_usdt_001" }
    "tokenin" { return "BTC" }
    "tokenout" { return "USDT" }
    "symbolorpair" { return "BTC/USDT" }
    "offlinebundlepath" { return "./bundles/sdk-offline-v1.zip" }
    "keyid" { return "key_20260317_demo" }
    "dataid" { return "local_data_001" }
    "plaintext" { return "example-plain-text" }
    "ciphertext" { return "base64:cipher..." }
    "nonce" { return "base64:nonce..." }
    default { return "example_$fieldName" }
  }
}

function Build-ExampleObject {
  param([string[]]$fields)
  $obj = [ordered]@{}
  foreach ($f in $fields) {
    $name = $f.Trim().TrimEnd('?')
    if (-not $name) { continue }
    if ($obj.Contains($name)) { continue }
    $obj[$name] = Get-ExampleValue -fieldName $name
  }
  return $obj
}

function Format-JsonBlock {
  param($data,[int]$Depth = 10)
  return ($data | ConvertTo-Json -Depth $Depth)
}

function Has-ConcreteRpc {
  param([string]$rpc)
  if (-not $rpc) { return $false }
  $r = (Remove-MdTicks $rpc).Trim().ToLowerInvariant()
  if ($r -eq "-" -or $r -eq "passthrough" -or $r -eq "batch passthrough" -or $r -eq "composed") { return $false }
  return $true
}

function Get-Category {
  param([string]$section,[string]$methodId)
  switch ($section) {
    "3" { return "00-core-client" }
    "4" { return "01-domain-discovery" }
    "5" { return "02-evm-plugin" }
    "6" {
      if ($methodId.StartsWith("web3003")) { return "03-web300-dao" }
      return "04-web300-dex-price"
    }
    "7" { return "05-wallet-transfer" }
    "8" { return "06-external-chain" }
    "9" { return "07-upgrade" }
    "10" { return "08-uca-persona" }
    "11" { return "09-key-management" }
    default { return "00-core-client" }
  }
}

function Get-ErrorCodesForCategory {
  param([string]$cat)
  switch ($cat) {
    "00-core-client" { return @("INVALID_PARAMS","RPC_TIMEOUT","UPSTREAM_RPC_ERROR","CIRCUIT_OPEN") }
    "01-domain-discovery" { return @("INVALID_PARAMS","UPSTREAM_RPC_ERROR") }
    "02-evm-plugin" { return @("INVALID_PARAMS","UPSTREAM_RPC_ERROR","SIGNATURE_INVALID","INSUFFICIENT_BALANCE") }
    "03-web300-dao" { return @("INVALID_PARAMS","UPSTREAM_RPC_ERROR","INSUFFICIENT_BALANCE") }
    "04-web300-dex-price" { return @("INVALID_PARAMS","UPSTREAM_RPC_ERROR","INSUFFICIENT_BALANCE") }
    "05-wallet-transfer" { return @("INVALID_PARAMS","SIGNATURE_INVALID","INSUFFICIENT_BALANCE","UPSTREAM_RPC_ERROR") }
    "06-external-chain" { return @("INVALID_PARAMS","UNSUPPORTED_CONNECTOR","UPSTREAM_RPC_ERROR","RPC_TIMEOUT") }
    "07-upgrade" { return @("INVALID_PARAMS","UPSTREAM_RPC_ERROR","INTERNAL_ERROR") }
    "08-uca-persona" { return @("INVALID_PARAMS","UPSTREAM_RPC_ERROR","INTERNAL_ERROR") }
    "09-key-management" { return @("INVALID_PARAMS","SIGNATURE_INVALID","INTERNAL_ERROR") }
    "10-user-identity" { return @("INVALID_PARAMS","INTERNAL_ERROR") }
    "11-local-privacy-zk" { return @("INVALID_PARAMS","INTERNAL_ERROR") }
    default { return @("INVALID_PARAMS","INTERNAL_ERROR") }
  }
}

function Parse-MethodsFromApiRef {
  param([string]$apiRefFile)
  $lines = Get-Content $apiRefFile
  $methods = @()
  $section = ""
  $inTable = $false
  $headerMap = @{}

  for ($i = 0; $i -lt $lines.Count; $i++) {
    $line = $lines[$i]

    if ($line -match "^##\s+([0-9]+)\.") {
      $section = $Matches[1]
      $inTable = $false
      $headerMap = @{}
      continue
    }

    if ($line -match "^\|\s*SDK method\s*\|") {
      $headers = Split-MarkdownRow -line $line
      $headerMap = @{}
      for ($h = 1; $h -lt ($headers.Length - 1); $h++) {
        $name = (Normalize-Cell $headers[$h]).ToLowerInvariant()
        $headerMap[$name] = $h - 1
      }
      $inTable = $true
      continue
    }

    if (-not $inTable) { continue }
    if ($line -match "^\|\s*---") { continue }
    if ($line -notmatch "^\|") {
      $inTable = $false
      $headerMap = @{}
      continue
    }

    $parts = Split-MarkdownRow -line $line
    if ($parts.Length -lt 3) { continue }
    $cells = @()
    for ($c = 1; $c -lt ($parts.Length - 1); $c++) {
      $cells += (Normalize-Cell $parts[$c])
    }

    $sdkIdx = if ($headerMap.Contains("sdk method")) { $headerMap["sdk method"] } else { 0 }
    $rpcIdx = if ($headerMap.Contains("rpc")) { $headerMap["rpc"] } else { 1 }
    $inIdx = if ($headerMap.Contains("input")) { $headerMap["input"] } else { -1 }
    $outIdx = if ($headerMap.Contains("output")) { $headerMap["output"] } else { -1 }
    $noteIdx = if ($headerMap.Contains("note")) { $headerMap["note"] } else { -1 }

    $sig = if ($sdkIdx -ge 0 -and $sdkIdx -lt $cells.Count) { $cells[$sdkIdx] } else { "" }
    if (-not $sig) { continue }

    $rpc = if ($rpcIdx -ge 0 -and $rpcIdx -lt $cells.Count) { $cells[$rpcIdx] } else { "-" }
    $paramSpec = if ($inIdx -ge 0 -and $inIdx -lt $cells.Count) { $cells[$inIdx] } else { "unknown" }
    $returnSpec = if ($outIdx -ge 0 -and $outIdx -lt $cells.Count) { $cells[$outIdx] } else { "unknown" }
    $note = if ($noteIdx -ge 0 -and $noteIdx -lt $cells.Count) { $cells[$noteIdx] } else { "" }

    $methodId = Get-MethodId $sig
    $cat = Get-Category -section $section -methodId $methodId

    $methods += [PSCustomObject]@{
      MethodId = $methodId
      Signature = $sig
      Rpc = $rpc
      ParamSpec = $paramSpec
      ReturnSpec = $returnSpec
      Note = $note
      Section = $section
      Category = $cat
    }
  }

  # Add section-12 methods from bullet list (not table-based in current reference).
  $extra = @(
    @{ MethodId = "userRegister"; Rpc = "wallet_userRegister"; Category = "10-user-identity" },
    @{ MethodId = "userGetProfile"; Rpc = "wallet_userGetProfile"; Category = "10-user-identity" },
    @{ MethodId = "userUpdateProfile"; Rpc = "wallet_userUpdateProfile"; Category = "10-user-identity" },
    @{ MethodId = "userSetKycPreference"; Rpc = "wallet_userSetKycPreference"; Category = "10-user-identity" },
    @{ MethodId = "userChangePassword"; Rpc = "wallet_userChangePassword"; Category = "10-user-identity" },
    @{ MethodId = "sdkGetLocalDataProtectionPolicy"; Rpc = "sdk_getLocalDataProtectionPolicy"; Category = "11-local-privacy-zk" },
    @{ MethodId = "sdkSetLocalDataProtectionPolicy"; Rpc = "sdk_setLocalDataProtectionPolicy"; Category = "11-local-privacy-zk" },
    @{ MethodId = "sdkProtectLocalData"; Rpc = "sdk_protectLocalData"; Category = "11-local-privacy-zk" },
    @{ MethodId = "sdkRecoverLocalData"; Rpc = "sdk_recoverLocalData"; Category = "11-local-privacy-zk" },
    @{ MethodId = "sdkGetLocalDataSeal"; Rpc = "sdk_getLocalDataSeal"; Category = "11-local-privacy-zk" },
    @{ MethodId = "sdkGenerateLocalDataZkProof"; Rpc = "sdk_generateLocalDataZkProof"; Category = "11-local-privacy-zk" },
    @{ MethodId = "sdkVerifyLocalDataZkProof"; Rpc = "sdk_verifyLocalDataZkProof"; Category = "11-local-privacy-zk" }
  )
  foreach ($e in $extra) {
    if (-not ($methods | Where-Object { $_.MethodId -eq $e.MethodId })) {
      $methods += [PSCustomObject]@{
        MethodId = $e.MethodId
        Signature = "$($e.MethodId)(input)"
        Rpc = $e.Rpc
        ParamSpec = "object"
        ReturnSpec = "unknown"
        Note = "Added from section-12 bullet list."
        Section = "12"
        Category = $e.Category
      }
    }
  }

  # Keep first by method id.
  $seen = @{}
  $uniq = @()
  foreach ($m in $methods) {
    if ($seen.ContainsKey($m.MethodId)) { continue }
    $seen[$m.MethodId] = $true
    $uniq += $m
  }
  return $uniq
}

if (-not (Test-Path $apiRefPath)) {
  throw "API reference not found: $apiRefPath"
}
if (-not (Test-Path $typesPath)) {
  throw "Types file not found: $typesPath"
}

$types = Parse-TypeInterfaces -typesFile $typesPath
$methods = Parse-MethodsFromApiRef -apiRefFile $apiRefPath

if (Test-Path $dictRoot) {
  Remove-Item -Recurse -Force $dictRoot
}
New-Item -ItemType Directory -Path $dictRoot | Out-Null
foreach ($cat in $categoryOrder) {
  New-Item -ItemType Directory -Path (Join-Path $dictRoot $cat) | Out-Null
}

$fieldDict = New-Object System.Collections.Generic.List[string]
$fieldDict.Add("# FIELD-DICTIONARY")
$fieldDict.Add("")
$fieldDict.Add("| Field | Rule |")
$fieldDict.Add("|---|---|")
foreach ($k in $fieldRules.Keys) {
  $fieldDict.Add("| $k | $($fieldRules[$k]) |")
}
[System.IO.File]::WriteAllText((Join-Path $dictRoot "FIELD-DICTIONARY.md"), ($fieldDict -join [Environment]::NewLine), [System.Text.UTF8Encoding]::new($false))

$err = New-Object System.Collections.Generic.List[string]
$err.Add("# ERROR-CODE-DICTIONARY")
$err.Add("")
$err.Add("| Code | Meaning | Trigger | Advice |")
$err.Add("|---|---|---|---|")
foreach ($code in $errorCatalog.Keys) {
  $m = $errorCatalog[$code]
  $err.Add("| $code | $($m.Meaning) | $($m.Trigger) | $($m.Advice) |")
}
[System.IO.File]::WriteAllText((Join-Path $dictRoot "ERROR-CODE-DICTIONARY.md"), ($err -join [Environment]::NewLine), [System.Text.UTF8Encoding]::new($false))

foreach ($m in $methods) {
  $catDir = Join-Path $dictRoot $m.Category

  $specFields = Get-FieldsFromSpec -spec $m.ParamSpec
  $paramNames = @()
  $paramNames += (Get-ParamNamesFromSignature -signature $m.Signature)
  $paramNames += $specFields
  $paramNames = $paramNames | Select-Object -Unique
  $paramNames = $paramNames | Where-Object { $_ -ne "input" -and $_ -ne "input?" }

  $returnFields = Get-FieldsFromSpec -spec $m.ReturnSpec

  $typeRefs = @()
  $combined = "$($m.ParamSpec) $($m.ReturnSpec)"
  $typeMatches = [regex]::Matches($combined, "\b[A-Z][A-Za-z0-9_]+\b")
  foreach ($tm in $typeMatches) {
    $typeName = $tm.Value
    if ($types.ContainsKey($typeName) -and ($typeRefs -notcontains $typeName)) {
      $typeRefs += $typeName
    }
  }

  $content = New-Object System.Collections.Generic.List[string]
  $content.Add("# $($m.MethodId)")
  $content.Add("")
  $content.Add("## 1. Method Overview")
  $content.Add("- SDK signature: $($m.Signature)")
  $content.Add("- RPC mapping: $($m.Rpc)")
  $content.Add("- Category: $($m.Category)")
  if ($m.Note) { $content.Add("- Note: $($m.Note)") }
  $content.Add("")

  $content.Add("## 2. Input")
  $content.Add("- Input spec: $($m.ParamSpec)")
  $content.Add("")
  $content.Add("### 2.1 Field Rules")
  $content.Add("| Field | Rule |")
  $content.Add("|---|---|")
  if ($paramNames.Count -eq 0) {
    $content.Add("| none | no input field |")
  } else {
    foreach ($p in $paramNames) {
      $content.Add("| $p | $(Get-Rule -field $p) |")
    }
  }
  $content.Add("")

  $content.Add("## 3. Output")
  $content.Add("- Output spec: $($m.ReturnSpec)")
  $content.Add("")
  $content.Add("### 3.1 Output Field Rules")
  $content.Add("| Field | Rule |")
  $content.Add("|---|---|")
  if ($returnFields.Count -eq 0) {
    $content.Add("| result | returns by $($m.ReturnSpec) semantics |")
  } else {
    foreach ($r in $returnFields) {
      $content.Add("| $r | $(Get-Rule -field $r) |")
    }
  }
  $content.Add("")

  $content.Add("## 4. Referenced Types")
  if ($typeRefs.Count -eq 0) {
    $content.Add("- No named type reference found in API spec text.")
  } else {
    foreach ($t in $typeRefs) {
      $content.Add("### $t")
      $content.Add("| Field | Type |")
      $content.Add("|---|---|")
      foreach ($f in $types[$t]) {
        $content.Add("| $($f.Name) | $($f.Type) |")
      }
      $content.Add("")
    }
  }
  $content.Add("")

  $content.Add("## 5. SDK Example")
  $content.Add('```ts')
  if ($paramNames.Count -eq 0) {
    $content.Add(("const result = await client.{0}();" -f $m.MethodId))
  } else {
    $obj = Build-ExampleObject -fields $paramNames
    $content.Add(("const result = await client.{0}(" -f $m.MethodId))
    $content.Add((Format-JsonBlock -data $obj))
    $content.Add(");")
  }
  $content.Add('```')
  $content.Add("")

  $content.Add("## 6. JSON-RPC Request Example")
  if (Has-ConcreteRpc -rpc $m.Rpc) {
    $rpcParams = @()
    if ($specFields.Count -gt 0) {
      $rpcParams += (Build-ExampleObject -fields $specFields)
    }
    $rpcReq = [ordered]@{
      jsonrpc = "2.0"
      id = 1
      method = (Remove-MdTicks $m.Rpc)
      params = $rpcParams
    }
    $content.Add('```json')
    $content.Add((Format-JsonBlock -data $rpcReq))
    $content.Add('```')
  } else {
    $content.Add("- This method is SDK-composed or local-only and does not map to one concrete RPC endpoint.")
  }
  $content.Add("")

  $content.Add("## 7. Success Response Example")
  $success = [ordered]@{
    ok = $true
    method = $m.MethodId
    result = "ok"
  }
  if ($returnFields.Count -gt 0) {
    $success["result"] = (Build-ExampleObject -fields $returnFields)
  } elseif (($m.ReturnSpec.ToLowerInvariant()).Contains("string")) {
    $success["result"] = "example_string_result"
  } elseif (($m.ReturnSpec.ToLowerInvariant()).Contains("boolean")) {
    $success["result"] = $true
  }
  $content.Add('```json')
  $content.Add((Format-JsonBlock -data $success))
  $content.Add('```')
  $content.Add("")

  $content.Add("## 8. Error Codes")
  $content.Add("- Full list: [ERROR-CODE-DICTIONARY](../ERROR-CODE-DICTIONARY.md)")
  $content.Add("")
  $content.Add("| Code | Meaning | Trigger | Advice |")
  $content.Add("|---|---|---|---|")
  $codes = Get-ErrorCodesForCategory -cat $m.Category
  foreach ($c in $codes) {
    $em = $errorCatalog[$c]
    if ($null -ne $em) {
      $content.Add("| $c | $($em.Meaning) | $($em.Trigger) | $($em.Advice) |")
    }
  }

  $filePath = Join-Path $catDir ($m.MethodId + ".md")
  [System.IO.File]::WriteAllText($filePath, ($content -join [Environment]::NewLine), [System.Text.UTF8Encoding]::new($false))
}

foreach ($cat in $categoryOrder) {
  $rows = $methods | Where-Object { $_.Category -eq $cat } | Sort-Object MethodId
  $r = New-Object System.Collections.Generic.List[string]
  $r.Add("# $cat")
  $r.Add("")
  $r.Add("- Category: $($categoryTitles[$cat])")
  $r.Add("- Method count: $($rows.Count)")
  $r.Add("")
  foreach ($m in $rows) {
    $r.Add("- [$($m.MethodId)](./$($m.MethodId).md)")
  }
  [System.IO.File]::WriteAllText((Join-Path $dictRoot $cat "README.md"), ($r -join [Environment]::NewLine), [System.Text.UTF8Encoding]::new($false))
}

$rootReadme = New-Object System.Collections.Generic.List[string]
$rootReadme.Add("# API-DICTIONARY")
$rootReadme.Add("")
$rootReadme.Add("- Purpose: website-ready API dictionary, split by category and method.")
$rootReadme.Add("- Method files: $($methods.Count)")
$rootReadme.Add("- Each method page contains: method overview, input/output field rules, type references, SDK/RPC examples, success/error examples, and error-code table.")
$rootReadme.Add("")
$rootReadme.Add("## Global Dictionaries")
$rootReadme.Add("- [FIELD-DICTIONARY.md](./FIELD-DICTIONARY.md)")
$rootReadme.Add("- [ERROR-CODE-DICTIONARY.md](./ERROR-CODE-DICTIONARY.md)")
$rootReadme.Add("")
$rootReadme.Add("## Categories")
foreach ($cat in $categoryOrder) {
  $count = ($methods | Where-Object { $_.Category -eq $cat }).Count
  $rootReadme.Add("- [$cat](./$cat/README.md) ($count) - $($categoryTitles[$cat])")
}
[System.IO.File]::WriteAllText((Join-Path $dictRoot "README.md"), ($rootReadme -join [Environment]::NewLine), [System.Text.UTF8Encoding]::new($false))

# Ensure docs index has dictionary entry.
$indexPath = Join-Path $docsRoot "INDEX.md"
if (Test-Path $indexPath) {
  $idx = Get-Content $indexPath
  if (-not (($idx -join "`n").Contains("API-DICTIONARY/README.md"))) {
    $out = New-Object System.Collections.Generic.List[string]
    foreach ($line in $idx) {
      $out.Add($line)
      if ($line -like "- SDK API reference*") {
        $out.Add("- API dictionary (split by category/method):")
        $out.Add('  - `API-DICTIONARY/README.md`')
      }
    }
    [System.IO.File]::WriteAllText($indexPath, ($out -join [Environment]::NewLine), [System.Text.UTF8Encoding]::new($false))
  }
}

"generated_methods=$($methods.Count)"
