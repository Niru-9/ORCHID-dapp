# Creates a fresh testnet market. Never modifies application settings or saved identities.
param([string]$Identity='orchid-admin-testnet', [switch]$Deploy)
$ErrorActionPreference = 'Stop'
if ($Identity -notmatch '^[a-z][a-z0-9-]{2,40}$') { throw 'Specify a local Stellar identity alias.' }
$contracts = Join-Path $PSScriptRoot 'frontend/o/contracts'
$wasmRoot = Join-Path $contracts 'baseline/rebuild/wasm32v1-none/release'
$native = 'CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC'
$usdc = 'CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA'
$feed = 'CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63'
$tested = @{
  rates_policy='8b7224175ebf12995d211069d02c03ab290d747df19befdc9712d7f57a635209'
  panel_policy='657e71d9f8de5b3a51718d063e404e56398ce783df30e571ff6a74c9dd602f52'
  pool='ca20528676496e36555e74b05f3ad23e550f6efdb00403e815832618dd3ca836'
  escrow='6d715b3792cb7c71068c49d38d3c31fc10ba4c6cda4bca37a8600462c2b18697'
}
foreach ($name in $tested.Keys) {
  $file=Join-Path $wasmRoot "orchid_$name.wasm"
  if ((Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash -ne $tested[$name]) {
    throw "Untested WASM for $name. Compare with the isolated deployment before proceeding."
  }
}
if (!$Deploy) { Write-Output 'All four WASMs match the isolated test. No transactions submitted.'; return }
$admin = stellar keys address $Identity
if ($LASTEXITCODE -or $admin -notmatch '^G[A-Z2-7]{55}$') { throw 'Missing admin identity' }
$common = @('--network','testnet','--source-account',$Identity)
function Publish-OrchidWasm([string]$Name) {
  $path=Join-Path $wasmRoot "orchid_$Name.wasm"
  $id = stellar contract deploy @common --wasm $path
  if ($LASTEXITCODE -or $id -notmatch '^C[A-Z2-7]{55}$') { throw "Deployment stopped at $Name" }
  Write-Host "$Name $id"
  return $id
}
$rates = Publish-OrchidWasm 'rates_policy'
$panel = Publish-OrchidWasm 'panel_policy'
$pool = Publish-OrchidWasm 'pool'
stellar contract invoke @common --id $pool --send=yes -- init_live --admin $admin --policy_id $rates --debt $native --collateral $usdc --feed $feed --symbol USDC
if ($LASTEXITCODE) { throw "Check pool initialization on $pool before continuing" }
$escrow = Publish-OrchidWasm 'escrow'
stellar contract invoke @common --id $escrow --send=yes -- init --admin $admin --policy_id $panel --stake_asset $native --fee_bps 100
if ($LASTEXITCODE) { throw "Check escrow initialization on $escrow before continuing" }
foreach ($method in 'feed_config','debt_asset','collateral_asset','get_pool_state') {
  stellar contract invoke @common --id $pool --send=no -- $method
  if ($LASTEXITCODE) { throw "Check $method on $pool" }
}
stellar contract invoke @common --id $escrow --send=no -- get_system_health
if ($LASTEXITCODE) { throw 'Check escrow health' }
Write-Output "VITE_POOL_CONTRACT_ID=$pool"
Write-Output "VITE_ESCROW_CONTRACT_ID=$escrow"
Write-Output "ESCROW_CONTRACT_ID=$escrow"
