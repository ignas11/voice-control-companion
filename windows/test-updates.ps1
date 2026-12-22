$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'vox-updates.ps1')
$root = Join-Path ([IO.Path]::GetTempPath()) ('vox-update-tests-' + [Guid]::NewGuid().ToString('N'))
[IO.Directory]::CreateDirectory($root) | Out-Null
Add-Type -AssemblyName System.IO.Compression.FileSystem

function Assert-True($value, [string]$name) {
    if (-not $value) { throw "FAIL: $name" }
    Write-Host "PASS: $name"
}
function Assert-Throws([scriptblock]$action, [string]$name) {
    $failed = $false
    try { & $action } catch { $failed = $true }
    Assert-True $failed $name
}
function New-TestZip([string]$path, $names, [string]$version = '0.2.1') {
    $archive = [IO.Compression.ZipFile]::Open($path, [IO.Compression.ZipArchiveMode]::Create)
    try {
        foreach ($name in $names) {
            $entry = $archive.CreateEntry($name)
            $writer = New-Object IO.StreamWriter($entry.Open())
            try {
                if ($name -eq 'vox-windows/vox-updates.ps1') { $writer.Write("\`$VoxWindowsVersion = '$version'") }
                else { $writer.Write('new content') }
            } finally { $writer.Dispose() }
        }
    } finally { $archive.Dispose() }
}
try {
    $valid = Join-Path $root 'valid.zip'
    $names = @($VoxPackageFiles | ForEach-Object { "vox-windows/$_" })
    New-TestZip $valid $names
    $hash = (Get-FileHash $valid -Algorithm SHA256).Hash.ToLowerInvariant()
    $stage = Join-Path $root 'valid-stage'
    Expand-VoxVerifiedPackage $valid $hash $stage
    Assert-True ((Get-ChildItem $stage).Count -eq 4) 'verified package extracts only its four files'
    $badStage = Join-Path $root 'wrong-hash'
    Assert-Throws { Expand-VoxVerifiedPackage $valid ('0' * 64) $badStage } 'rejects changed download'
    Assert-True (-not (Test-Path $badStage)) 'does not extract unverified download'
    $traversal = Join-Path $root 'traversal.zip'
    New-TestZip $traversal @('vox-windows/vox-windows.ps1', 'vox-windows/vox-updates.ps1', 'vox-windows/Iniciar-Vox.cmd', '../LEEME.txt')
    Assert-Throws { Expand-VoxVerifiedPackage $traversal (Get-FileHash $traversal).Hash.ToLowerInvariant() (Join-Path $root 'unsafe') } 'rejects traversal paths'
    $duplicate = Join-Path $root 'duplicate.zip'
    New-TestZip $duplicate @('vox-windows/vox-windows.ps1', 'vox-windows/vox-updates.ps1', 'vox-windows/Iniciar-Vox.cmd', 'vox-windows/Iniciar-Vox.cmd')
    Assert-Throws { Expand-VoxVerifiedPackage $duplicate (Get-FileHash $duplicate).Hash.ToLowerInvariant() (Join-Path $root 'duplicate') } 'rejects duplicate archive entries'
    $target = Join-Path $root 'installed'
    [IO.Directory]::CreateDirectory($target) | Out-Null
    foreach ($name in $VoxPackageFiles) { Set-Content (Join-Path $target $name) 'original' }
    $incomplete = Join-Path $root 'incomplete'
    [IO.Directory]::CreateDirectory($incomplete) | Out-Null
    Set-Content (Join-Path $incomplete 'vox-windows.ps1') 'partial change'
    Assert-Throws { Install-VoxStagedPackage $incomplete $target (Join-Path $root 'backup') } 'rolls back incomplete replacement'
    foreach ($name in $VoxPackageFiles) { Assert-True ((Get-Content (Join-Path $target $name) -Raw).Trim() -eq 'original') "restores $name" }

    # Stub only HTTPS transport; exercise the production updater and its fixed origin.
    $script:fixture = $valid
    $script:remoteVersion = '0.2.1'
    $script:remoteHash = $hash
    $script:requests = @()
    function Invoke-WebRequest {
        param($Uri, [switch]$UseBasicParsing, $MaximumRedirection, $TimeoutSec, $OutFile)
        $script:requests += [string]$Uri
        Assert-True ($MaximumRedirection -eq 0) 'does not follow redirects to other origins'
        if ($OutFile) { Copy-Item $script:fixture $OutFile }
        else { return @{ Content = (@{ version = $script:remoteVersion; sha256 = $script:remoteHash } | ConvertTo-Json) } }
    }
    $result = Update-VoxWindows '0.2.1' $target
    Assert-True ($result -eq '0.2.1') 'applies the accepted newer version'
    Assert-True ($script:requests[0] -eq "$VoxUpdateOrigin/api/public/windows-release" -and $script:requests[1] -eq "$VoxUpdateOrigin/api/public/windows-package") 'only uses the pinned production endpoints'
    Assert-True ((Get-Content (Join-Path $target 'vox-windows.ps1') -Raw) -eq 'new content') 'replaces installed files with verified package'
    $script:remoteVersion = '0.1.0'
    Assert-Throws { Update-VoxWindows '0.1.0' $target } 'does not downgrade'
    $script:remoteVersion = '0.2.2'
    Assert-Throws { Update-VoxWindows '0.2.1' $target } 'requires the exact release accepted by the user'
    $script:remoteVersion = '0.2.1'
    $mismatch = Join-Path $root 'wrong-version.zip'
    New-TestZip $mismatch $names '0.9.0'
    $script:fixture = $mismatch
    $script:remoteHash = (Get-FileHash $mismatch).Hash.ToLowerInvariant()
    Assert-Throws { Update-VoxWindows '0.2.1' $target } 'rejects a package with a different version'
} finally { Remove-Item $root -Recurse -Force -ErrorAction SilentlyContinue }
