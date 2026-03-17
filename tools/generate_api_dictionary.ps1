param(
  [string]$Root = "../novovm-wallet-sdk"
)

$ErrorActionPreference = "Stop"

$docsRoot = Join-Path $Root "docs_CN"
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
  "00-core-client" = "客户端与基础调用"
  "01-domain-discovery" = "域探测与通用面"
  "02-evm-plugin" = "EVM 插件兼容快捷方法"
  "03-web300-dao" = "WEB300 DAO"
  "04-web300-dex-price" = "WEB300 DEX / 双轨价格"
  "05-wallet-transfer" = "统一资产查询与转账"
  "06-external-chain" = "外链工具层"
  "07-upgrade" = "核心自动升级"
  "08-uca-persona" = "UCA / Persona 账户图"
  "09-key-management" = "密钥管理"
  "10-user-identity" = "用户身份（可选 KYC）"
  "11-local-privacy-zk" = "本地数据隐私 / ZK"
}

$fieldRules = @{
  "connector" = "可选值: evm / btc / solana / ton / tron。"
  "domain" = "可选值: novovm_mainnet / evm_plugin / external_chain。"
  "chain" = "链标识字符串；示例: mainnet / 1 / bitcoin-mainnet / solana-mainnet-beta。"
  "chainId" = "链 ID，字符串；EVM 例: 1、11155111；也可用业务链标识。"
  "chainNamespace" = "链命名空间；示例: evm / btc / solana / ton / tron。"
  "standard" = "可选值: web30 / web3001 / web3002 / native / erc20 / erc721 / erc1155。"
  "assetId" = "资产标识；示例: NOVO / USDT / BTC。"
  "amount" = "字符串，使用最小单位，禁止浮点。"
  "amountIn" = "输入数量，字符串，最小单位。"
  "minAmountOut" = "最小可接受输出数量，字符串，最小单位。"
  "slippageBps" = "滑点，基点(BPS)；100 = 1%。"
  "from" = "来源地址；必须与签名账户一致。"
  "to" = "目标地址。"
  "address" = "链上地址字符串。"
  "walletAddress" = "钱包地址字符串。"
  "owner" = "资产所有者地址。"
  "txHash" = "交易哈希。"
  "status" = "交易状态原文；常见 submitted/pending/confirmed/failed。"
  "signedPayload" = "已签名载荷；EVM 常为 raw tx，BTC 常为 raw tx hex。"
  "unsignedPayload" = "待签名载荷。"
  "payloadFormat" = "待签名载荷格式；常见 evm_rlp / btc_psbt / solana_message / ton_boc / tron_raw。"
  "signIntentId" = "签名意图 ID，字符串；用于签名链路关联与防重放。"
  "blockTag" = "EVM 块标签；常用 latest/pending 或十六进制块高。"
  "method" = "RPC 方法名字符串。"
  "params" = "RPC 参数对象或数组。"
  "requests" = "批量请求数组，元素: {method, params?}。"
  "onProgress" = "进度回调函数。"
  "onStatus" = "状态回调函数。"
  "waitForFinal" = "布尔值；是否轮询到最终状态。"
  "signer" = "实现 TransferIntentSigner 的签名器。"
  "liteSigner" = "Key SDK Lite 签名器实例。"
  "signerMode" = "可选值: airgap_qr / usb_c / local。"
  "password" = "本地模式必填，用于解锁密钥或本地数据。"
  "exportPassword" = "导出密钥备份口令。"
  "storePassword" = "导入后本地存储口令。"
  "oldPassword" = "旧密码。"
  "newPassword" = "新密码。"
  "proofBundle" = "ZK 证明包对象。"
  "proofType" = "可选值: bulletproof / groth16 / ringct（部分接口允许 none）。"
  "kycMode" = "可选值: none / basic / enhanced。"
  "consent" = "KYC 同意标记，布尔值。"
  "channel" = "可选值: stable / beta / canary。"
  "policy" = "策略对象；结构见关联类型字段。"
  "policyOverride" = "临时策略覆盖对象；仅当前调用生效。"
  "ucaId" = "统一账户 ID（UCA）。"
  "userId" = "用户 ID。"
  "proposalId" = "提案 ID。"
  "proposal_id" = "提案 ID（RPC snake_case 字段）。"
  "voter" = "投票人地址/标识。"
  "vote" = "投票值；for/against/abstain。"
  "weight" = "投票权重，数字或数字字符串。"
  "cursor" = "分页游标。"
  "limit" = "分页条数上限。"
  "poolId" = "AMM 池 ID。"
  "pool_id" = "AMM 池 ID（RPC snake_case 字段）。"
  "tokenIn" = "输入资产 ID。"
  "tokenOut" = "输出资产 ID。"
  "symbolOrPair" = "单个资产符号或交易对，如 BTC/USDT。"
  "symbol_or_pair" = "单个资产符号或交易对（snake_case）。"
  "symbolOrPairs" = "符号/交易对数组。"
  "symbols_or_pairs" = "符号/交易对数组（snake_case）。"
  "signedIntent" = "已签名意图对象或编码串。"
  "broadcast" = "是否广播，布尔值。"
  "intentId" = "意图 ID。"
  "packageNames" = "待升级包名列表。"
  "offlineBundlePath" = "离线升级包路径。"
  "plan" = "离线升级执行计划对象。"
  "hooks" = "升级生命周期钩子对象。"
  "updated" = "是否更新成功，布尔值。"
  "applied" = "是否已应用升级，布尔值。"
  "rollbackAvailable" = "是否可回滚，布尔值。"
  "removed" = "是否删除成功，布尔值。"
  "removedPersonaCount" = "删除 UCA 时一并移除的 persona 数量。"
  "keyId" = "密钥 ID。"
  "oldKeyId" = "旧密钥 ID。"
  "newKey" = "新密钥元信息对象。"
  "setDefault" = "是否设为默认。"
  "newLabel" = "新的标签字符串。"
  "labelOverride" = "导入/恢复时覆盖标签。"
  "keepOld" = "轮换后是否保留旧密钥。"
  "backup" = "密钥备份包对象。"
  "transfer" = "转账输入对象；结构见关联类型字段。"
  "built" = "已构建交易对象。"
  "sign" = "签名结果对象。"
  "submit" = "提交结果对象。"
  "submitStatusSummary" = "提交阶段状态摘要。"
  "finalStatus" = "最终状态查询原文结果。"
  "finalStatusSummary" = "最终阶段状态摘要。"
  "receipt" = "链上回执对象。"
  "raw" = "连接器原始响应对象（透传）。"
  "rawTx" = "原始交易（通常 hex）。"
  "challenge" = "挑战字符串（用于证明/签名）。"
  "dataId" = "本地数据 ID。"
  "plainText" = "明文数据。"
  "cipherText" = "密文数据。"
  "nonce" = "随机数/nonce。"
  "tag" = "AEAD tag（可选）。"
  "valid" = "校验结果，布尔值。"
  "includeDomains" = "聚合查询包含的域列表。"
  "displayAmount" = "展示金额（按 decimals 格式化后的字符串）。"
  "deadlineUnix" = "截止时间（Unix 秒时间戳）。"
  "resolver" = "策略解析器函数。"
  "transport" = "进程内 RPC 传输器。"
  "router" = "外链路由器实例。"
  "mgr" = "本地管理器实例。"
  "options" = "客户端初始化选项。"
  "domain?" = "同 domain，可选。"
  "chain?" = "同 chain，可选。"
  "endpoint?" = "远端 JSON-RPC endpoint，可选。"
  "input" = "复合参数对象；结构见本页关联类型字段。"
  "input?" = "复合参数对象（可选）；结构见本页关联类型字段。"
  "resolver?" = "策略解析器函数（可选）。"
  "transport?" = "进程内 RPC 传输器（可选）。"
  "router?" = "外链路由器实例（可选）。"
  "mgr?" = "本地管理器实例（可选）。"
}

function Normalize-Cell {
  param([string]$text)
  if (-not $text) { return "" }
  $t = $text.Trim()
  $t = $t -replace "`r", ""
  $t = $t -replace "`n", " "
  $t = $t -replace "\s+", " "
  $t = $t.Trim('`')
  return $t
}

function Get-MethodId {
  param([string]$signature)
  $s = Normalize-Cell $signature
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
  $s = Normalize-Cell $signature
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
  $s = Normalize-Cell $spec
  if (-not $s) { return @() }

  $fields = @()
  if ($s -match "\{.*\}") {
    $matches = [regex]::Matches($s, "\b[a-z][a-zA-Z0-9_]*\??\b")
    foreach ($m in $matches) {
      $fields += $m.Value
    }
  } elseif ($s.StartsWith("[")) {
    $matches = [regex]::Matches($s, "\b[a-z][a-zA-Z0-9_]*\??\b")
    foreach ($m in $matches) {
      $fields += $m.Value
    }
  }

  $stop = @(
    "string","unknown","void","promise","array","with","status","polling","parameters","tracking","input","submit","same","as",
    "boolean","number","record","object","null","undefined","true","false"
  )
  $out = @()
  foreach ($f in $fields) {
    $key = $f.ToLowerInvariant()
    if ($stop -contains $key) { continue }
    if ($out -notcontains $f) {
      $out += $f
    }
  }
  return $out
}

function Get-Rule {
  param([string]$field)
  $f = $field.Trim()
  if ($fieldRules.ContainsKey($f)) { return $fieldRules[$f] }
  $f2 = $f.TrimEnd('?')
  if ($fieldRules.ContainsKey($f2)) { return $fieldRules[$f2] }
  return "见 [FIELD-DICTIONARY](../FIELD-DICTIONARY.md)。"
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
  param(
    [string]$fieldName,
    [string]$category = ""
  )

  $f = $fieldName.Trim().TrimEnd('?')
  $k = $f.ToLowerInvariant()

  switch ($k) {
    "connector" { return "btc" }
    "domain" { return "external_chain" }
    "chain" { return "bitcoin-mainnet" }
    "chainid" { return "1" }
    "chainnamespace" { return "btc" }
    "standard" { return "native" }
    "assetid" { return "BTC" }
    "amount" { return "100000" }
    "amountin" { return "100000" }
    "minamountout" { return "99000" }
    "slippagebps" { return 50 }
    "from" { return "bc1qfromexample0000000000000000000000000000" }
    "to" { return "bc1qtoexample000000000000000000000000000000" }
    "address" { return "0x1111111111111111111111111111111111111111" }
    "owner" { return "bc1qownerexample000000000000000000000000000" }
    "walletaddress" { return "0x2222222222222222222222222222222222222222" }
    "txhash" { return "0xabc123abc123abc123abc123abc123abc123abc123abc123abc123abc123abcd" }
    "status" { return "submitted" }
    "signedpayload" { return "020000000001..." }
    "unsignedpayload" { return "cHNidP8BA..." }
    "payloadformat" { return "btc_psbt" }
    "signintentid" { return "intent_20260317_0001" }
    "method" { return "eth_chainId" }
    "params" { return @() }
    "requests" { return @(@{ method = "eth_chainId"; params = @() }) }
    "onprogress" { return "<ProgressHandler>" }
    "onstatus" { return "<TxStatusHandler>" }
    "waitforfinal" { return $true }
    "signer" { return "<TransferIntentSigner>" }
    "litesigner" { return "<KeyLiteModeSigner>" }
    "signermode" { return "usb_c" }
    "password" { return "Passw0rd!Example" }
    "exportpassword" { return "ExportPass!Example" }
    "storepassword" { return "StorePass!Example" }
    "prooftype" { return "bulletproof" }
    "kycmode" { return "none" }
    "channel" { return "stable" }
    "consent" { return $true }
    "policy" { return @{ autoUpgradeEnabled = $false; channel = "stable"; allowMajorUpgrade = $false; offlineBundleOnly = $false } }
    "policyoverride" { return @{ maxFeePerGas = "20000000000" } }
    "ucaid" { return "uca_20260317_demo" }
    "userid" { return "user_20260317_demo" }
    "proposalid" { return "proposal_001" }
    "proposal_id" { return "proposal_001" }
    "voter" { return "0x3333333333333333333333333333333333333333" }
    "vote" { return "for" }
    "weight" { return "1" }
    "cursor" { return "0" }
    "limit" { return 20 }
    "poolid" { return "pool_btc_usdt_001" }
    "pool_id" { return "pool_btc_usdt_001" }
    "tokenin" { return "BTC" }
    "tokenout" { return "USDT" }
    "symbolorpair" { return "BTC/USDT" }
    "symbol_or_pair" { return "BTC/USDT" }
    "symbolorpairs" { return @("BTC/USDT","ETH/USDT") }
    "symbols_or_pairs" { return @("BTC/USDT","ETH/USDT") }
    "signedintent" { return @{ signIntentId = "intent_20260317_0001"; signature = "0xdeadbeef" } }
    "broadcast" { return $true }
    "intentid" { return "intent_20260317_0001" }
    "packagenames" { return @("sdk-ts","key-sdk-lite-ts") }
    "offlinebundlepath" { return "./bundles/sdk-offline-v1.zip" }
    "plan" { return @{ channel = "stable"; packageNames = @("sdk-ts") } }
    "hooks" { return @{ beforeActivate = "<fn>"; afterActivate = "<fn>" } }
    "updated" { return $true }
    "applied" { return $true }
    "rollbackavailable" { return $false }
    "removed" { return $true }
    "removedpersonacount" { return 1 }
    "keyid" { return "key_20260317_demo" }
    "oldkeyid" { return "key_old_20260317_demo" }
    "newkey" { return @{ keyId = "key_new_20260317_demo"; algorithm = "secp256k1"; isDefault = $true } }
    "setdefault" { return $true }
    "newlabel" { return "rotated-key-20260317" }
    "labeloverride" { return "imported-key-20260317" }
    "keepold" { return $false }
    "backup" { return @{ version = "v1"; cipherText = "base64:..."; nonce = "nonce:..." } }
    "transfer" { return @{ domain = "novovm_mainnet"; chain = "mainnet"; standard = "native"; assetId = "NOVO"; from = "novo1from..."; to = "novo1to..."; amount = "1000000" } }
    "built" { return @{ unsignedPayload = "0xunsigned..."; signIntentId = "intent_20260317_0001" } }
    "sign" { return @{ signedPayload = "0xsigned..."; signerMode = "usb_c" } }
    "submit" { return @{ txHash = "0xabc123..."; status = "submitted" } }
    "submitstatussummary" { return @{ rawStatus = "submitted"; canonicalStatus = "submitted"; statusLabel = "已提交" } }
    "finalstatus" { return @{ status = "confirmed"; receipt = @{ status = "0x1" } } }
    "finalstatussummary" { return @{ rawStatus = "confirmed"; canonicalStatus = "confirmed"; statusLabel = "已确认" } }
    "receipt" { return @{ blockNumber = "0x12345"; status = "0x1" } }
    "raw" { return @{ provider = "example"; data = "..." } }
    "rawtx" { return "020000000001..." }
    "challenge" { return "challenge_20260317_demo" }
    "dataid" { return "local_data_001" }
    "plaintext" { return "example-plain-text" }
    "ciphertext" { return "base64:cipher..." }
    "nonce" { return "base64:nonce..." }
    "tag" { return "base64:tag..." }
    "proofbundle" { return @{ proofType = "bulletproof"; proof = "base64:proof..." } }
    "valid" { return $true }
    "includedomains" { return @("novovm_mainnet","evm_plugin","external_chain") }
    "displayamount" { return "0.001" }
    "deadlineunix" { return 1760000000 }
    "resolver" { return "<resolver-fn>" }
    "transport" { return "<json-rpc-transport>" }
    "router" { return "<external-asset-router>" }
    "mgr" { return "<manager-instance>" }
    "options" { return @{ rpcTransport = "<json-rpc-transport>" } }
    "input" { return @{ example = "see-associated-types" } }
    default { return "example_$f" }
  }
}

function Build-ExampleObject {
  param([string[]]$fields,[string]$category = "")
  $obj = [ordered]@{}
  foreach ($field in $fields) {
    $name = $field.Trim().TrimEnd('?')
    if (-not $name) { continue }
    if ($obj.Contains($name)) { continue }
    $obj[$name] = Get-ExampleValue -fieldName $name -category $category
  }
  return $obj
}

function Format-JsonBlock {
  param($data, [int]$Depth = 10)
  return ($data | ConvertTo-Json -Depth $Depth)
}

function Get-SdkCallExample {
  param($method, [string[]]$paramNames, [string[]]$specFields)

  $methodId = $method.MethodId
  if ($methodId -eq "newWalletSdkClient") {
    return @(
      "const client = new WalletSdkClient({",
      "  rpcTransport: myInProcTransport",
      "});"
    )
  }

  if ($method.ParamSpec -match "^\s*\[") {
    if ($paramNames.Count -eq 0) {
      return @("const result = await client.$methodId();")
    }
    $args = @()
    foreach ($p in $paramNames) {
      $args += (Get-ExampleValue -fieldName $p -category $method.Category)
    }
    $argsText = ($args | ForEach-Object {
      if ($_ -is [string]) { "'$_'" } else { ($_ | ConvertTo-Json -Compress) }
    }) -join ", "
    return @("const result = await client.$methodId($argsText);")
  }

  if ($specFields.Count -gt 0) {
    $obj = Build-ExampleObject -fields $specFields -category $method.Category
    $json = Format-JsonBlock -data $obj
    return @(
      "const result = await client.$methodId(",
      $json,
      ");"
    )
  }

  if ($paramNames.Count -eq 0) {
    return @("const result = await client.$methodId();")
  }

  $args = @()
  foreach ($p in $paramNames) {
    $args += (Get-ExampleValue -fieldName $p -category $method.Category)
  }
  $argsText = ($args | ForEach-Object {
    if ($_ -is [string]) { "'$_'" } else { ($_ | ConvertTo-Json -Compress) }
  }) -join ", "
  return @("const result = await client.$methodId($argsText);")
}

function Get-SuccessResultExample {
  param($method, [string[]]$returnFields)

  if ($returnFields.Count -gt 0) {
    return (Build-ExampleObject -fields $returnFields -category $method.Category)
  }

  $spec = ($method.ReturnSpec ?? "").ToLowerInvariant()
  switch ($method.MethodId) {
    "ethChainId" { return "0x1" }
    "ethBlockNumber" { return "0x12d687" }
    "ethGetBalance" { return "0xde0b6b3a7640000" }
    "ethSendRawTransaction" { return "0xabc123abc123abc123abc123abc123abc123abc123abc123abc123abc123abcd" }
    default {
      if ($spec -like "record*") { return @{ "sdk-ts" = "1.0.0"; "key-sdk-lite-ts" = "1.0.0" } }
      if ($spec -like "*string*") { return "example_string_result" }
      if ($spec -like "*boolean*") { return $true }
      return "ok"
    }
  }
}

function Has-ConcreteRpc {
  param([string]$rpc)
  if (-not $rpc) { return $false }
  if ($rpc -eq "-") { return $false }
  if ($rpc -match "组合调用|透传|本地离线引擎") { return $false }
  if ($rpc -match "\\+") { return $false }
  return $true
}

$errorCatalog = [ordered]@{
  "INVALID_PARAMS" = [ordered]@{
    Meaning = "入参校验失败"
    Trigger = "缺少必填字段、字段类型错误、字段值不在可选范围"
    Advice = "对照方法页入参字段字典与 FIELD-DICTIONARY 修正参数"
  }
  "UNSUPPORTED_CONNECTOR" = [ordered]@{
    Meaning = "外链 connector 不支持"
    Trigger = "connector 不是 evm/btc/solana/ton/tron"
    Advice = "改用受支持 connector，并检查拼写"
  }
  "UNSUPPORTED_DOMAIN" = [ordered]@{
    Meaning = "domain 不支持"
    Trigger = "domain 不是 novovm_mainnet/evm_plugin/external_chain"
    Advice = "按字段字典修正 domain"
  }
  "INSUFFICIENT_BALANCE" = [ordered]@{
    Meaning = "余额不足"
    Trigger = "转账金额+手续费超出可用余额"
    Advice = "先查询余额，降低 amount 或补充余额"
  }
  "SIGNATURE_INVALID" = [ordered]@{
    Meaning = "签名无效"
    Trigger = "签名内容与待签名载荷不一致，或签名器返回格式错误"
    Advice = "重新构建并签名，校验 signIntentId/unsignedPayload 一致"
  }
  "NONCE_TOO_LOW" = [ordered]@{
    Meaning = "nonce 过低"
    Trigger = "EVM 广播交易的 nonce 小于链上预期"
    Advice = "重新读取 nonce 后重签并重发"
  }
  "REPLACEMENT_UNDERPRICED" = [ordered]@{
    Meaning = "替换交易费率不足"
    Trigger = "同 nonce 交易替换时，费率提升不满足网络策略"
    Advice = "提高 maxFeePerGas / maxPriorityFeePerGas 后重发"
  }
  "MAX_FEE_BELOW_BASE_FEE" = [ordered]@{
    Meaning = "maxFee 低于 base fee"
    Trigger = "EIP-1559 交易参数不满足当前区块费率"
    Advice = "提高 maxFeePerGas 并重签"
  }
  "POLICY_REJECTED" = [ordered]@{
    Meaning = "策略门禁拒绝"
    Trigger = "UCA 策略（白名单/额度/域链约束）判定不通过"
    Advice = "调整策略或更换目标地址/金额后重试"
  }
  "LOCAL_MODE_PASSWORD_REQUIRED" = [ordered]@{
    Meaning = "本地模式缺少密码"
    Trigger = "本地密钥/隐私接口未传 password"
    Advice = "补充 password 或切换远端模式"
  }
  "KEY_NOT_FOUND" = [ordered]@{
    Meaning = "密钥不存在"
    Trigger = "keyId 错误或密钥已删除"
    Advice = "先调用 walletListKeys/walletGetKeyMeta 确认 keyId"
  }
  "UCA_NOT_FOUND" = [ordered]@{
    Meaning = "UCA 不存在"
    Trigger = "ucaId 未创建或已删除"
    Advice = "先创建 UCA 或检查 ucaId"
  }
  "PERSONA_NOT_FOUND" = [ordered]@{
    Meaning = "Persona 不存在"
    Trigger = "地址映射未绑定或已解绑"
    Advice = "先 walletBindPersona，再执行交易"
  }
  "PERSONA_ALREADY_BOUND" = [ordered]@{
    Meaning = "Persona 已绑定到其他 UCA"
    Trigger = "同一 persona 重复绑定"
    Advice = "先解绑旧绑定，再绑定新 UCA"
  }
  "USER_NOT_FOUND" = [ordered]@{
    Meaning = "用户不存在"
    Trigger = "userId 不存在或未注册"
    Advice = "先注册或确认 userId"
  }
  "KYC_CONSENT_REQUIRED" = [ordered]@{
    Meaning = "缺少 KYC 同意"
    Trigger = "接口要求 consent=true 但未提供"
    Advice = "补充 consent 或改用无需 KYC 的流程"
  }
  "LOCAL_DATA_NOT_FOUND" = [ordered]@{
    Meaning = "本地数据不存在"
    Trigger = "dataId 对应的本地密文/seal 不存在"
    Advice = "先检查 dataId 或重新执行 protect 流程"
  }
  "ZK_PROOF_INVALID" = [ordered]@{
    Meaning = "ZK 证明无效"
    Trigger = "proofBundle 与 challenge/dataId 不匹配"
    Advice = "重新生成证明并校验 challenge 一致"
  }
  "UPDATE_POLICY_REJECTED" = [ordered]@{
    Meaning = "升级策略拒绝"
    Trigger = "channel/major/pinnedVersion 不满足策略"
    Advice = "调整升级策略或选择兼容版本"
  }
  "PACKAGE_NOT_FOUND" = [ordered]@{
    Meaning = "升级包不存在"
    Trigger = "packageNames 或离线包路径错误"
    Advice = "检查 packageNames 与 offlineBundlePath"
  }
  "ROLLBACK_NOT_AVAILABLE" = [ordered]@{
    Meaning = "回滚不可用"
    Trigger = "当前版本没有可回滚快照"
    Advice = "先执行可回滚升级流程再尝试回滚"
  }
  "RPC_TIMEOUT" = [ordered]@{
    Meaning = "RPC 超时"
    Trigger = "远端节点响应超时或网络不稳定"
    Advice = "重试、切换节点或提高超时"
  }
  "CIRCUIT_OPEN" = [ordered]@{
    Meaning = "熔断开启"
    Trigger = "短时间连续失败达到阈值"
    Advice = "等待熔断窗口结束或切换后端"
  }
  "UPSTREAM_RPC_ERROR" = [ordered]@{
    Meaning = "上游 RPC 错误"
    Trigger = "节点返回业务错误（含链上拒绝）"
    Advice = "查看 error.message 并按链规则修正交易参数"
  }
  "INTERNAL_ERROR" = [ordered]@{
    Meaning = "内部错误"
    Trigger = "未知异常或未分类错误"
    Advice = "保留请求/错误上下文并重试；必要时升级 SDK"
  }
}

function Get-ErrorCodesForMethod {
  param($method)

  $codes = New-Object System.Collections.Generic.List[string]
  $codes.Add("INVALID_PARAMS")

  $id = $method.MethodId
  $cat = $method.Category

  if ($cat -eq "00-core-client") {
    $codes.Add("RPC_TIMEOUT")
    $codes.Add("CIRCUIT_OPEN")
    $codes.Add("UPSTREAM_RPC_ERROR")
  }
  if ($cat -eq "01-domain-discovery") {
    $codes.Add("UPSTREAM_RPC_ERROR")
  }
  if ($cat -eq "02-evm-plugin") {
    $codes.Add("UPSTREAM_RPC_ERROR")
    if ($id -eq "ethSendRawTransaction") {
      $codes.Add("NONCE_TOO_LOW")
      $codes.Add("REPLACEMENT_UNDERPRICED")
      $codes.Add("MAX_FEE_BELOW_BASE_FEE")
      $codes.Add("SIGNATURE_INVALID")
      $codes.Add("INSUFFICIENT_BALANCE")
    }
  }
  if ($cat -eq "03-web300-dao" -or $cat -eq "04-web300-dex-price") {
    $codes.Add("UPSTREAM_RPC_ERROR")
    $codes.Add("INSUFFICIENT_BALANCE")
    $codes.Add("POLICY_REJECTED")
  }
  if ($cat -eq "05-wallet-transfer") {
    $codes.Add("INSUFFICIENT_BALANCE")
    $codes.Add("SIGNATURE_INVALID")
    $codes.Add("POLICY_REJECTED")
    $codes.Add("UCA_NOT_FOUND")
    $codes.Add("PERSONA_NOT_FOUND")
    $codes.Add("UPSTREAM_RPC_ERROR")
  }
  if ($cat -eq "06-external-chain") {
    $codes.Add("UNSUPPORTED_CONNECTOR")
    $codes.Add("UPSTREAM_RPC_ERROR")
    $codes.Add("RPC_TIMEOUT")
    $codes.Add("SIGNATURE_INVALID")
    $codes.Add("INSUFFICIENT_BALANCE")
  }
  if ($cat -eq "07-upgrade") {
    $codes.Add("UPDATE_POLICY_REJECTED")
    $codes.Add("PACKAGE_NOT_FOUND")
    $codes.Add("ROLLBACK_NOT_AVAILABLE")
    $codes.Add("INTERNAL_ERROR")
  }
  if ($cat -eq "08-uca-persona") {
    $codes.Add("UCA_NOT_FOUND")
    $codes.Add("PERSONA_NOT_FOUND")
    $codes.Add("PERSONA_ALREADY_BOUND")
  }
  if ($cat -eq "09-key-management") {
    $codes.Add("LOCAL_MODE_PASSWORD_REQUIRED")
    $codes.Add("KEY_NOT_FOUND")
    $codes.Add("INTERNAL_ERROR")
  }
  if ($cat -eq "10-user-identity") {
    $codes.Add("USER_NOT_FOUND")
    $codes.Add("KYC_CONSENT_REQUIRED")
    $codes.Add("INTERNAL_ERROR")
  }
  if ($cat -eq "11-local-privacy-zk") {
    $codes.Add("LOCAL_MODE_PASSWORD_REQUIRED")
    $codes.Add("LOCAL_DATA_NOT_FOUND")
    $codes.Add("ZK_PROOF_INVALID")
    $codes.Add("INTERNAL_ERROR")
  }

  $uniq = @()
  foreach ($c in $codes) {
    if ($uniq -notcontains $c) { $uniq += $c }
  }
  return $uniq
}

function Get-Category {
  param([string]$sectionId,[string]$methodId)
  switch ($sectionId) {
    "4.1" { return "00-core-client" }
    "4.2" { return "01-domain-discovery" }
    "4.3" { return "02-evm-plugin" }
    "4.4" {
      if ($methodId.StartsWith("web3003")) { return "03-web300-dao" }
      return "04-web300-dex-price"
    }
    "4.5" { return "05-wallet-transfer" }
    "4.6" { return "06-external-chain" }
    "4.7" { return "07-upgrade" }
    "4.8" { return "08-uca-persona" }
    "4.9" { return "09-key-management" }
    "4.10" { return "10-user-identity" }
    "4.11" { return "11-local-privacy-zk" }
    default { return "00-core-client" }
  }
}

$types = Parse-TypeInterfaces -typesFile $typesPath

# Recreate dictionary tree.
if (Test-Path $dictRoot) {
  Remove-Item -Recurse -Force $dictRoot
}
New-Item -ItemType Directory -Path $dictRoot | Out-Null
foreach ($cat in $categoryOrder) {
  New-Item -ItemType Directory -Path (Join-Path $dictRoot $cat) | Out-Null
}

# Field dictionary.
$fieldDict = @'
# FIELD-DICTIONARY

## 1. 通用枚举

| 字段 | 可选值 / 规则 |
|---|---|
| `connector` | `evm` \| `btc` \| `solana` \| `ton` \| `tron` |
| `domain` | `novovm_mainnet` \| `evm_plugin` \| `external_chain` |
| `standard` | `web30` \| `web3001` \| `web3002` \| `native` \| `erc20` \| `erc721` \| `erc1155` |
| `signerMode` | `airgap_qr` \| `usb_c` \| `local` |
| `channel` | `stable` \| `beta` \| `canary` |
| `kycMode` | `none` \| `basic` \| `enhanced` |
| `proofType` | `bulletproof` \| `groth16` \| `ringct`（部分接口支持 `none`） |

## 2. 链与资产标识

| 字段 | 规则 |
|---|---|
| `chain` | 链标识字符串，示例：`mainnet`、`1`、`bitcoin-mainnet`、`solana-mainnet-beta` |
| `chainId` | 链 ID 字符串，示例：`1`、`11155111`、`bitcoin-mainnet` |
| `chainNamespace` | 链命名空间，示例：`evm`、`btc`、`solana`、`ton`、`tron` |
| `assetId` | 资产标识，示例：`NOVO`、`USDT`、`BTC` |
| `standard` | 资产标准，见上方通用枚举 |
| `address` | 通用地址字符串 |
| `owner` | 资产所有者地址 |
| `from` | 发送方地址，必须与签名账户一致 |
| `to` | 接收方地址 |
| `walletAddress` | 钱包地址（聚合查询场景） |
| `ucaId` | 统一账户 ID |
| `userId` | 用户 ID |

## 3. 交易与签名字段

| 字段 | 规则 |
|---|---|
| `amount` | 字符串，使用最小单位（Wei / sats / lamports 等） |
| `amountIn` | 输入数量（最小单位） |
| `minAmountOut` | 最小可接受输出数量（最小单位） |
| `slippageBps` | 滑点基点，`100 = 1%` |
| `deadlineUnix` | Unix 秒时间戳 |
| `unsignedPayload` | 待签名载荷 |
| `signedPayload` | 已签名载荷；EVM 常为 raw tx，BTC 常为 raw tx hex |
| `payloadFormat` | 典型值：`evm_rlp`、`btc_psbt`、`solana_message`、`ton_boc`、`tron_raw` |
| `signIntentId` | 签名意图 ID，用于关联与防重放 |
| `signedIntent` | 已签名交易意图对象或编码串 |
| `txHash` | 交易哈希 |
| `status` | 原始状态文本（submitted/pending/confirmed/failed 等） |
| `receipt` | 链回执对象（结构依链而异） |
| `raw` | 连接器原始响应（透传） |
| `rawTx` | 原始交易 hex |
| `transfer` | 转账输入对象，结构见对应方法“关联类型字段” |
| `built` | 构建结果对象 |
| `sign` | 签名结果对象 |
| `submit` | 提交结果对象 |
| `submitStatusSummary` | 提交阶段状态摘要 |
| `finalStatus` | 最终状态原文结果 |
| `finalStatusSummary` | 最终阶段状态摘要 |
| `broadcast` | 是否广播，布尔值 |

## 4. DAO / DEX / 价格字段

| 字段 | 规则 |
|---|---|
| `proposalId` | 提案 ID（camelCase） |
| `proposal_id` | 提案 ID（snake_case） |
| `voter` | 投票人地址/标识 |
| `vote` | `for` / `against` / `abstain` |
| `weight` | 投票权重（数字或数字字符串） |
| `poolId` | 资金池 ID（camelCase） |
| `pool_id` | 资金池 ID（snake_case） |
| `tokenIn` | 输入资产 ID |
| `tokenOut` | 输出资产 ID |
| `symbolOrPair` | 单个符号/交易对，如 `BTC/USDT` |
| `symbol_or_pair` | snake_case 版本 |
| `symbolOrPairs` | 符号/交易对数组 |
| `symbols_or_pairs` | snake_case 版本 |

## 5. 密钥与本地隐私字段

| 字段 | 规则 |
|---|---|
| `keyId` | 密钥 ID |
| `oldKeyId` | 旧密钥 ID |
| `newKey` | 新密钥元信息对象 |
| `setDefault` | 是否设为默认 |
| `keepOld` | 轮换后是否保留旧密钥 |
| `newLabel` | 新标签 |
| `labelOverride` | 标签覆盖 |
| `backup` | 备份包对象 |
| `password` | 本地模式必填，解锁密钥/数据 |
| `exportPassword` | 导出备份口令 |
| `storePassword` | 导入后存储口令 |
| `policy` | 策略对象（结构见关联类型） |
| `policyOverride` | 本次调用策略覆盖对象 |
| `challenge` | 挑战字符串 |
| `dataId` | 本地数据 ID |
| `plainText` | 明文 |
| `cipherText` | 密文 |
| `nonce` | nonce |
| `tag` | AEAD tag |
| `proofBundle` | ZK 证明包 |
| `valid` | 校验是否通过（布尔值） |

## 6. 升级与分页字段

| 字段 | 规则 |
|---|---|
| `channel` | 升级通道：`stable` / `beta` / `canary` |
| `packageNames` | 目标包名数组 |
| `offlineBundlePath` | 离线升级包路径 |
| `plan` | 离线升级计划对象 |
| `hooks` | 升级钩子对象 |
| `applied` | 是否已应用（布尔值） |
| `updated` | 是否更新成功（布尔值） |
| `rollbackAvailable` | 是否可回滚（布尔值） |
| `cursor` | 分页游标 |
| `limit` | 分页上限 |
| `includeDomains` | 聚合查询包含的域数组 |

## 7. 通用容器参数

| 字段 | 规则 |
|---|---|
| `input` / `input?` | 复合参数对象，具体结构见方法页“关联类型字段” |
| `options` | 客户端初始化选项对象 |
| `resolver` / `resolver?` | 策略解析器函数 |
| `transport` / `transport?` | 进程内 RPC 传输器 |
| `router` / `router?` | 外链路由器实例 |
| `mgr` / `mgr?` | 本地管理器实例 |
'@
Set-Content -Path (Join-Path $dictRoot "FIELD-DICTIONARY.md") -Value $fieldDict -Encoding UTF8

# Global error-code dictionary.
$errDoc = New-Object System.Collections.Generic.List[string]
$errDoc.Add("# ERROR-CODE-DICTIONARY")
$errDoc.Add("")
$errDoc.Add("- 目的：提供统一错误码语义、触发场景、处理建议。")
$errDoc.Add("")
$errDoc.Add("| 错误码 | 含义 | 触发场景 | 处理建议 |")
$errDoc.Add("|---|---|---|---|")
foreach ($code in $errorCatalog.Keys) {
  $meta = $errorCatalog[$code]
  $errDoc.Add("| $code | $($meta.Meaning) | $($meta.Trigger) | $($meta.Advice) |")
}
[System.IO.File]::WriteAllText((Join-Path $dictRoot "ERROR-CODE-DICTIONARY.md"), ($errDoc -join [Environment]::NewLine), [System.Text.UTF8Encoding]::new($false))

$lines = Get-Content $apiRefPath
$section = ""
$inTable = $false
$headerSeen = $false
$methods = @()

for ($i = 0; $i -lt $lines.Count; $i++) {
  $line = $lines[$i]

  if ($line -match "^###\s+(4\.[0-9]+)\s+") {
    $section = $Matches[1]
    $inTable = $false
    $headerSeen = $false
    continue
  }

  if ($line -match "^###\s+5\.") {
    break
  }

  if ($line -match "^\|\s*SDK 方法\s*\|") {
    $inTable = $true
    $headerSeen = $true
    continue
  }

  if (-not $inTable) { continue }
  if (-not $headerSeen) { continue }

  if ($line -notmatch "^\|") {
    $inTable = $false
    $headerSeen = $false
    continue
  }

  if ($line -match "^\|\s*---") { continue }

  $parts = $line.Split('|')
  if ($parts.Length -lt 6) { continue }

  $cells = @()
  for ($c = 1; $c -lt ($parts.Length - 1); $c++) {
    $cells += (Normalize-Cell $parts[$c])
  }

  if ($cells.Count -lt 4) { continue }
  $sigCell = $cells[0]
  if (-not $sigCell) { continue }

  $methodId = Get-MethodId $sigCell
  if (-not $methodId) { continue }

  $rpc = $cells[1]
  $paramSpec = $cells[2]
  $returnSpec = $cells[3]
  $note = if ($cells.Count -ge 5) { $cells[4] } else { "" }

  $category = Get-Category -sectionId $section -methodId $methodId

  $methods += [PSCustomObject]@{
    MethodId = $methodId
    Signature = $sigCell
    Rpc = $rpc
    ParamSpec = $paramSpec
    ReturnSpec = $returnSpec
    Note = $note
    Section = $section
    Category = $category
  }
}

# Remove duplicate method IDs, keep first occurrence.
$seen = @{}
$uniq = @()
foreach ($m in $methods) {
  if ($seen.ContainsKey($m.MethodId)) { continue }
  $seen[$m.MethodId] = $true
  $uniq += $m
}
$methods = $uniq

# Generate method files.
foreach ($m in $methods) {
  $catDir = Join-Path $dictRoot $m.Category

  $specFields = Get-FieldsFromSpec -spec $m.ParamSpec
  $paramNames = @()
  $paramNames += (Get-ParamNamesFromSignature -signature $m.Signature)
  $paramNames += $specFields
  $paramNames = $paramNames | Select-Object -Unique
  if ($specFields.Count -gt 0) {
    $paramNames = $paramNames | Where-Object { $_ -ne "input" -and $_ -ne "input?" }
  }
  $dedup = @()
  $seenBase = @{}
  foreach ($pn in $paramNames) {
    $base = $pn.Trim().TrimEnd('?')
    if (-not $base) { continue }
    if ($seenBase.ContainsKey($base)) { continue }
    $seenBase[$base] = $true
    $dedup += $pn
  }
  $paramNames = $dedup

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
  $content.Add("## 1. 方法定位")
  $content.Add("- SDK 方法签名：$($m.Signature)")
  $content.Add("- RPC 映射：$($m.Rpc)")
  $content.Add("- 所属分类：$($m.Category)")
  if ($m.Note) {
    $content.Add("- 说明：$($m.Note)")
  }
  $content.Add("")

  $content.Add("## 2. 入参总览")
  $content.Add("- 规格：$($m.ParamSpec)")
  $content.Add("")
  $content.Add("### 2.1 入参字段字典")
  $content.Add("| 字段 | 可选值/规则 |")
  $content.Add("|---|---|")
  if ($paramNames.Count -eq 0) {
    $content.Add("| 无 | 无 |")
  } else {
    foreach ($p in $paramNames) {
      $content.Add("| $p | $(Get-Rule -field $p) |")
    }
  }
  $content.Add("")

  $content.Add("## 3. 回参总览")
  $content.Add("- 规格：$($m.ReturnSpec)")
  $content.Add("")
  $content.Add("### 3.1 回参字段字典")
  $content.Add("| 字段 | 规则 |")
  $content.Add("|---|---|")
  if ($returnFields.Count -eq 0) {
    $content.Add("| result | 按 $($m.ReturnSpec) 返回。 |")
  } else {
    foreach ($r in $returnFields) {
      $content.Add("| $r | $(Get-Rule -field $r) |")
    }
  }
  $content.Add("")

  $content.Add("## 4. 关联类型字段")
  if ($typeRefs.Count -eq 0) {
    $content.Add("- 无命名类型引用。")
  } else {
    foreach ($t in $typeRefs) {
      $content.Add("### $t")
      $content.Add("| 字段 | 类型 |")
      $content.Add("|---|---|")
      foreach ($f in $types[$t]) {
        $content.Add("| $($f.Name) | $($f.Type) |")
      }
      $content.Add("")
    }
  }
  $content.Add("")

  $content.Add("## 5. SDK 调用示例（完整）")
  $content.Add('```ts')
  $sdkExampleLines = Get-SdkCallExample -method $m -paramNames $paramNames -specFields $specFields
  foreach ($line in $sdkExampleLines) {
    $content.Add($line)
  }
  $content.Add('```')
  $content.Add("")

  $content.Add("## 6. JSON-RPC 请求示例")
  if (Has-ConcreteRpc -rpc $m.Rpc) {
    $rpcParams = @()
    if ($m.ParamSpec -match "^\s*\[") {
      if ($specFields.Count -gt 0) {
        foreach ($sf in $specFields) {
          $rpcParams += (Get-ExampleValue -fieldName $sf -category $m.Category)
        }
      }
    } elseif ($specFields.Count -gt 0) {
      $rpcParams += (Build-ExampleObject -fields $specFields -category $m.Category)
    }
    $rpcReq = [ordered]@{
      jsonrpc = "2.0"
      id = 1
      method = $m.Rpc
      params = $rpcParams
    }
    $content.Add('```json')
    $content.Add((Format-JsonBlock -data $rpcReq))
    $content.Add('```')
  } else {
    $content.Add("- 该方法为 SDK 组合/本地方法，不对应单一 RPC 方法。")
  }
  $content.Add("")

  $content.Add("## 7. 成功响应示例")
  $successResult = Get-SuccessResultExample -method $m -returnFields $returnFields
  $successResp = [ordered]@{
    ok = $true
    method = $m.MethodId
    result = $successResult
  }
  $content.Add('```json')
  $content.Add((Format-JsonBlock -data $successResp))
  $content.Add('```')
  $content.Add("")

  $content.Add("## 8. 失败响应示例")
  $errorResp = [ordered]@{
    ok = $false
    method = $m.MethodId
    error = [ordered]@{
      code = "INVALID_PARAMS"
      message = "parameter validation failed"
      details = @(
        "请检查入参字段是否缺失",
        "请检查字段取值是否符合本页入参字段字典约束"
      )
    }
  }
  $content.Add('```json')
  $content.Add((Format-JsonBlock -data $errorResp))
  $content.Add('```')
  $content.Add("")

  $content.Add("## 9. 说明")
  $content.Add("- 本页 JSON 为开发模板，字段命名与结构以 SDK 当前版本代码为准。")
  $content.Add("- 字段取值范围、单位、格式以 [FIELD-DICTIONARY](../FIELD-DICTIONARY.md) 为准。")
  $content.Add("- 若方法含关联类型，请优先按关联类型字段传参，避免只看示例直接硬编码。")
  $content.Add("")

  $content.Add("## 10. 错误码字典")
  $content.Add("- 全量错误码总表见 [ERROR-CODE-DICTIONARY](../ERROR-CODE-DICTIONARY.md)。")
  $content.Add("")
  $content.Add("| 错误码 | 含义 | 触发场景 | 处理建议 |")
  $content.Add("|---|---|---|---|")
  $methodCodes = Get-ErrorCodesForMethod -method $m
  foreach ($ec in $methodCodes) {
    if ($errorCatalog.Contains($ec)) {
      $em = $errorCatalog[$ec]
      $content.Add("| $ec | $($em.Meaning) | $($em.Trigger) | $($em.Advice) |")
    } else {
      $content.Add("| $ec | - | - | - |")
    }
  }

  $path = Join-Path $catDir ($m.MethodId + ".md")
  [System.IO.File]::WriteAllText($path, ($content -join [Environment]::NewLine), [System.Text.UTF8Encoding]::new($false))
}

# Category README
foreach ($cat in $categoryOrder) {
  $rows = $methods | Where-Object { $_.Category -eq $cat } | Sort-Object MethodId
  $r = New-Object System.Collections.Generic.List[string]
  $r.Add("# $cat")
  $r.Add("")
  $r.Add("- 分类：$($categoryTitles[$cat])")
  $r.Add("- 方法总数：$($rows.Count)")
  $r.Add("")
  foreach ($m in $rows) {
    $r.Add("- [$($m.MethodId)](./$($m.MethodId).md)")
  }
  [System.IO.File]::WriteAllText((Join-Path $dictRoot $cat "README.md"), ($r -join [Environment]::NewLine), [System.Text.UTF8Encoding]::new($false))
}

# Root README
$total = $methods.Count
$rootReadme = New-Object System.Collections.Generic.List[string]
$rootReadme.Add("# API-DICTIONARY")
$rootReadme.Add("")
$rootReadme.Add("- 目标：用于网站内容组织的 API 方法字典（分功能、分方法、分文件）。")
$rootReadme.Add("- 统计：方法文件总数 $total。")
$rootReadme.Add("- 每个方法页包含：参数规则、关联类型、SDK 调用示例、JSON-RPC 请求示例、成功/失败响应示例、使用说明。")
$rootReadme.Add("")
$rootReadme.Add("## 全局字典")
$rootReadme.Add("- [FIELD-DICTIONARY.md](./FIELD-DICTIONARY.md)")
$rootReadme.Add("- [ERROR-CODE-DICTIONARY.md](./ERROR-CODE-DICTIONARY.md)")
$rootReadme.Add("")
$rootReadme.Add("## 分类目录")
foreach ($cat in $categoryOrder) {
  $count = ($methods | Where-Object { $_.Category -eq $cat }).Count
  $rootReadme.Add("- [$cat](./$cat/README.md) ($count) - $($categoryTitles[$cat])")
}
[System.IO.File]::WriteAllText((Join-Path $dictRoot "README.md"), ($rootReadme -join [Environment]::NewLine), [System.Text.UTF8Encoding]::new($false))

# docs_CN INDEX add dictionary entry if absent.
$indexPath = Join-Path $docsRoot "INDEX.md"
$idx = Get-Content $indexPath
$needle = "- API 字典（按功能/按方法分文件）："
if (-not ($idx -join "`n").Contains("API-DICTIONARY/README.md")) {
  $out = New-Object System.Collections.Generic.List[string]
  foreach ($line in $idx) {
    $out.Add($line)
    if ($line -like "- SDK API 方法对照*" -and -not $out.Contains($needle)) {
      $out.Add($needle)
      $out.Add('  - `API-DICTIONARY/README.md`')
    }
  }
  [System.IO.File]::WriteAllText($indexPath, ($out -join [Environment]::NewLine), [System.Text.UTF8Encoding]::new($false))
}

"generated_methods=$($methods.Count)"
