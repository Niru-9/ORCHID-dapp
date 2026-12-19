$ErrorActionPreference = 'Stop'
$dir = Join-Path $PSScriptRoot 'frontend/o/contracts/host-tools/stellar-30.1.0'
New-Item -ItemType Directory -Path $dir -Force | Out-Null
$file = 'stellar-cli-30.1.0-x86_64-pc-windows-msvc.tar.gz'
$archive = Join-Path $dir $file
if (!(Test-Path -LiteralPath $archive)) {
    $ProgressPreference = 'SilentlyContinue'
    Invoke-WebRequest "https://github.com/stellar/stellar-cli/releases/download/v30.1.0/$file" -OutFile $archive -UseBasicParsing
}
if ((Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash -ne 'a0693b01f566231e2b223f7fa421a40c0a54f1c9414d17a5dbcaa0a8a57fc218') { throw 'Stellar archive checksum mismatch' }
tar.exe -xf $archive -C $dir stellar.exe
if ($LASTEXITCODE) { throw 'Could not extract stellar.exe' }
$env:Path = "$dir;$env:Path"
stellar.exe --version
