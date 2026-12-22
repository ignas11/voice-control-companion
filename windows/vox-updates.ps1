# This origin is the immutable production URL of this Lovable project.
# Never accept download URLs, script contents or checksums from a loopback caller.
$VoxWindowsVersion = '0.2.0'
$VoxUpdateOrigin = 'https://project--6800146f-c925-44f9-bf74-e1dec0616cd1.lovable.app'
$VoxPackageFiles = @('vox-windows.ps1', 'vox-updates.ps1', 'Iniciar-Vox.cmd', 'LEEME.txt')

function Get-VoxRemoteRelease {
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
    $response = Invoke-WebRequest -Uri "$VoxUpdateOrigin/api/public/windows-release" -UseBasicParsing -MaximumRedirection 0 -TimeoutSec 15
    $release = $response.Content | ConvertFrom-Json
    if ([string]$release.version -notmatch '^\d+\.\d+\.\d+$' -or [string]$release.sha256 -notmatch '^[a-f0-9]{64}$') {
        throw 'La informacion de actualizacion no es valida.'
    }
    return $release
}

function Expand-VoxVerifiedPackage([string]$zipPath, [string]$expectedHash, [string]$destination) {
    if ($expectedHash -notmatch '^[a-f0-9]{64}$') { throw 'La verificacion no es valida.' }
    if ((Get-Item -LiteralPath $zipPath).Length -gt 1048576) { throw 'El paquete es demasiado grande.' }
    $actual = (Get-FileHash -LiteralPath $zipPath -Algorithm SHA256).Hash.ToLowerInvariant()
    if ($actual -cne $expectedHash) { throw 'La descarga no coincide. No se reemplazo ningun archivo.' }
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $archive = [IO.Compression.ZipFile]::OpenRead($zipPath)
    try {
        $expected = @($VoxPackageFiles | ForEach-Object { "vox-windows/$_" })
        if ($archive.Entries.Count -ne $expected.Count) { throw 'El paquete tiene archivos inesperados.' }
        $seen = @{}
        $total = 0
        foreach ($entry in $archive.Entries) {
            if ($expected -cnotcontains $entry.FullName -or $seen.ContainsKey($entry.FullName)) { throw 'El paquete tiene rutas o archivos inesperados.' }
            $seen[$entry.FullName] = $true
            $total += $entry.Length
            if ($entry.Length -le 0 -or $total -gt 1048576) { throw 'El contenido del paquete no es valido.' }
        }
        [IO.Directory]::CreateDirectory($destination) | Out-Null
        foreach ($entry in $archive.Entries) {
            $path = Join-Path $destination ([IO.Path]::GetFileName($entry.FullName))
            [IO.Compression.ZipFileExtensions]::ExtractToFile($entry, $path, $false)
        }
    } finally { $archive.Dispose() }
}

function Install-VoxStagedPackage([string]$staging, [string]$target, [string]$backup) {
    [IO.Directory]::CreateDirectory($backup) | Out-Null
    foreach ($name in $VoxPackageFiles) {
        Copy-Item -LiteralPath (Join-Path $target $name) -Destination (Join-Path $backup $name) -ErrorAction Stop
    }
    try {
        foreach ($name in $VoxPackageFiles) {
            Copy-Item -LiteralPath (Join-Path $staging $name) -Destination (Join-Path $target $name) -Force -ErrorAction Stop
        }
    } catch {
        foreach ($name in $VoxPackageFiles) {
            Copy-Item -LiteralPath (Join-Path $backup $name) -Destination (Join-Path $target $name) -Force -ErrorAction Stop
        }
        throw 'No se pudo instalar. Se restauro la version anterior.'
    }
}

function Update-VoxWindows([string]$requestedVersion, [string]$target) {
    if ($requestedVersion -notmatch '^\d+\.\d+\.\d+$') { throw 'La version solicitada no es valida.' }
    $release = Get-VoxRemoteRelease
    if ([string]$release.version -cne $requestedVersion) { throw 'La version publicada cambio. Volve a comprobar las actualizaciones.' }
    if ([version]$release.version -le [version]$VoxWindowsVersion) { throw 'El ayudante ya esta actualizado.' }
    $temporary = Join-Path ([IO.Path]::GetTempPath()) ("vox-update-" + [Guid]::NewGuid().ToString('N'))
    [IO.Directory]::CreateDirectory($temporary) | Out-Null
    try {
        $zip = Join-Path $temporary 'update.zip'
        Invoke-WebRequest -Uri "$VoxUpdateOrigin/api/public/windows-package" -UseBasicParsing -MaximumRedirection 0 -TimeoutSec 30 -OutFile $zip | Out-Null
        $staging = Join-Path $temporary 'staged'
        Expand-VoxVerifiedPackage $zip ([string]$release.sha256) $staging
        # Ensure that the verified package describes the version that was accepted.
        $source = Get-Content -LiteralPath (Join-Path $staging 'vox-updates.ps1') -Raw
        if ($source -notmatch ("\`$VoxWindowsVersion = '" + [regex]::Escape($requestedVersion) + "'")) { throw 'La version del paquete no coincide.' }
        Install-VoxStagedPackage $staging $target (Join-Path $temporary 'backup')
        return $requestedVersion
    } finally { Remove-Item -LiteralPath $temporary -Recurse -Force -ErrorAction SilentlyContinue }
}