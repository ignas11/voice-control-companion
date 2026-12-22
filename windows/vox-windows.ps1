$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'vox-updates.ps1')
$restartAfterUpdate = $false

$AudioSource = @'
using System;
using System.Runtime.InteropServices;

namespace Vox {
    [ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")]
    public class MMDeviceEnumeratorComObject { }

    public enum EDataFlow { eRender, eCapture, eAll }
    public enum ERole { eConsole, eMultimedia, eCommunications }

    [ComImport, Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    public interface IMMDeviceEnumerator {
        int NotImplementedEnumAudioEndpoints();
        [PreserveSig] int GetDefaultAudioEndpoint(EDataFlow dataFlow, ERole role, out IMMDevice device);
    }

    [ComImport, Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    public interface IMMDevice {
        [PreserveSig] int Activate(ref Guid id, uint classContext, IntPtr activationParameters, [MarshalAs(UnmanagedType.IUnknown)] out object instance);
    }

    [ComImport, Guid("657804FA-D6AD-4496-8A60-352752AF4F89"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    public interface IAudioEndpointVolume {
        int RegisterControlChangeNotify(IntPtr notify);
        int UnregisterControlChangeNotify(IntPtr notify);
        int GetChannelCount(out uint channelCount);
        int SetMasterVolumeLevelScalar(float level, ref Guid eventContext);
        int SetMasterVolumeLevel(float levelDb, ref Guid eventContext);
        int GetMasterVolumeLevelScalar(out float level);
        int GetMasterVolumeLevel(out float levelDb);
        int SetChannelVolumeLevelScalar(uint channel, float level, ref Guid eventContext);
        int SetChannelVolumeLevel(uint channel, float levelDb, ref Guid eventContext);
        int GetChannelVolumeLevelScalar(uint channel, out float level);
        int GetChannelVolumeLevel(uint channel, out float levelDb);
        int SetMute([MarshalAs(UnmanagedType.Bool)] bool mute, ref Guid eventContext);
        int GetMute([MarshalAs(UnmanagedType.Bool)] out bool mute);
    }

    public static class AudioController {
        private const uint ClsCtxAll = 23;
        private static void Check(int result) {
            if (result != 0) throw new InvalidOperationException("Windows audio error: " + result.ToString("X8"));
        }

        private static IAudioEndpointVolume OpenEndpoint() {
            IMMDeviceEnumerator enumerator = (IMMDeviceEnumerator)new MMDeviceEnumeratorComObject();
            IMMDevice device;
            Check(enumerator.GetDefaultAudioEndpoint(EDataFlow.eRender, ERole.eMultimedia, out device));
            Guid audioEndpointId = new Guid("657804FA-D6AD-4496-8A60-352752AF4F89");
            object instance;
            Check(device.Activate(ref audioEndpointId, ClsCtxAll, IntPtr.Zero, out instance));
            Marshal.ReleaseComObject(device);
            Marshal.ReleaseComObject(enumerator);
            return (IAudioEndpointVolume)instance;
        }

        public static int GetVolume() {
            IAudioEndpointVolume endpoint = OpenEndpoint();
            try {
                float level;
                Check(endpoint.GetMasterVolumeLevelScalar(out level));
                return (int)Math.Round(level * 100);
            } finally { Marshal.ReleaseComObject(endpoint); }
        }

        public static bool GetMute() {
            IAudioEndpointVolume endpoint = OpenEndpoint();
            try {
                bool mute;
                Check(endpoint.GetMute(out mute));
                return mute;
            } finally { Marshal.ReleaseComObject(endpoint); }
        }

        public static void SetMute(bool mute) {
            IAudioEndpointVolume endpoint = OpenEndpoint();
            try {
                Guid eventContext = Guid.Empty;
                Check(endpoint.SetMute(mute, ref eventContext));
            } finally { Marshal.ReleaseComObject(endpoint); }
        }

        public static void ChangeVolume(float difference) {
            IAudioEndpointVolume endpoint = OpenEndpoint();
            try {
                float current;
                Check(endpoint.GetMasterVolumeLevelScalar(out current));
                float next = (float)Math.Max(0, Math.Min(1, current + difference));
                Guid eventContext = Guid.Empty;
                Check(endpoint.SetMasterVolumeLevelScalar(next, ref eventContext));
            } finally { Marshal.ReleaseComObject(endpoint); }
        }

        [DllImport("user32.dll")]
        private static extern void keybd_event(byte virtualKey, byte scanCode, uint flags, UIntPtr extraInfo);

        public static void PlayPause() {
            const byte mediaPlayPause = 0xB3;
            const uint keyUp = 0x0002;
            keybd_event(mediaPlayPause, 0, 0, UIntPtr.Zero);
            keybd_event(mediaPlayPause, 0, keyUp, UIntPtr.Zero);
        }
    }
}
'@

Add-Type -TypeDefinition $AudioSource -Language CSharp

function New-PairingToken {
    $bytes = New-Object byte[] 32
    $random = [System.Security.Cryptography.RandomNumberGenerator]::Create()
    try { $random.GetBytes($bytes) } finally { $random.Dispose() }
    return ([BitConverter]::ToString($bytes)).Replace('-', '').ToLowerInvariant()
}

function Test-PairingToken([string]$presented, [string]$expected) {
    if ($null -eq $presented -or $presented.Length -ne $expected.Length) { return $false }
    $difference = 0
    for ($index = 0; $index -lt $expected.Length; $index++) {
        $difference = $difference -bor ([int][char]$presented[$index] -bxor [int][char]$expected[$index])
    }
    return $difference -eq 0
}

function Set-Cors($context) {
    $origin = $context.Request.Headers['Origin']
    if (-not [string]::IsNullOrWhiteSpace($origin)) {
        $context.Response.AddHeader('Access-Control-Allow-Origin', $origin)
        $context.Response.AddHeader('Vary', 'Origin')
    }
    $context.Response.AddHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type')
    $context.Response.AddHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
    $context.Response.AddHeader('Access-Control-Allow-Private-Network', 'true')
    $context.Response.AddHeader('Cache-Control', 'no-store')
}

function Send-Json($context, [int]$status, $payload) {
    Set-Cors $context
    $context.Response.StatusCode = $status
    if ($null -eq $payload) {
        $context.Response.ContentLength64 = 0
    } else {
        $json = $payload | ConvertTo-Json -Compress
        $bytes = [Text.Encoding]::UTF8.GetBytes($json)
        $context.Response.ContentType = 'application/json; charset=utf-8'
        $context.Response.ContentLength64 = $bytes.Length
        $context.Response.OutputStream.Write($bytes, 0, $bytes.Length)
    }
    $context.Response.OutputStream.Close()
}

function Test-Authorized($context, [string]$token) {
    $authorization = $context.Request.Headers['Authorization']
    if ($null -eq $authorization -or -not $authorization.StartsWith('Bearer ', [StringComparison]::Ordinal)) { return $false }
    return Test-PairingToken $authorization.Substring(7) $token
}

$token = if ($env:VOX_PAIRING_TOKEN -match '^[a-f0-9]{64}$') { $env:VOX_PAIRING_TOKEN } else { New-PairingToken }
Remove-Item Env:VOX_PAIRING_TOKEN -ErrorAction SilentlyContinue
$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add('http://127.0.0.1:47653/')

try {
    $listener.Start()
    Clear-Host
    Write-Host "VOX - AYUDANTE DE WINDOWS $VoxWindowsVersion" -ForegroundColor Green
    Write-Host ''
    Write-Host 'Mantene esta ventana abierta mientras usas los comandos.' 
    Write-Host 'Copia esta clave en el panel Windows de la app:' 
    Write-Host ''
    Write-Host $token -ForegroundColor Yellow
    Write-Host ''
    Write-Host 'Solo escucha en esta computadora (127.0.0.1). No abras puertos del firewall.'
    Write-Host 'La clave cambia cada vez que reinicias el ayudante.'
    Write-Host ''

    while ($listener.IsListening) {
        $context = $listener.GetContext()
        try {
            $request = $context.Request
            if ($request.HttpMethod -eq 'OPTIONS') {
                Send-Json $context 204 $null
                continue
            }
            if (-not (Test-Authorized $context $token)) {
                Send-Json $context 401 @{ ok = $false; error = 'unauthorized' }
                continue
            }
            if ($request.HttpMethod -eq 'GET' -and $request.Url.AbsolutePath -eq '/status') {
                Send-Json $context 200 @{ application = 'Vox Windows'; version = 1; releaseVersion = $VoxWindowsVersion; supportsUpdates = $true }
                continue
            }
            if ($request.HttpMethod -eq 'POST' -and $request.Url.AbsolutePath -eq '/update') {
                if ($request.ContentLength64 -lt 1 -or $request.ContentLength64 -gt 256) {
                    Send-Json $context 413 @{ ok = $false; error = 'invalid_update_request' }
                    continue
                }
                $reader = New-Object IO.StreamReader($request.InputStream, $request.ContentEncoding)
                try { $body = $reader.ReadToEnd() | ConvertFrom-Json } finally { $reader.Dispose() }
                try {
                    $installed = Update-VoxWindows ([string]$body.version) $PSScriptRoot
                    Send-Json $context 200 @{ ok = $true; releaseVersion = $installed }
                    $restartAfterUpdate = $true
                    break
                } catch {
                    Send-Json $context 400 @{ ok = $false; error = 'update_failed'; message = $_.Exception.Message }
                }
                continue
            }
            if ($request.HttpMethod -eq 'POST' -and $request.Url.AbsolutePath -eq '/command') {
                if ($request.ContentLength64 -gt 2048) {
                    Send-Json $context 413 @{ ok = $false; error = 'request_too_large' }
                    continue
                }
                $reader = New-Object IO.StreamReader($request.InputStream, $request.ContentEncoding)
                try { $body = $reader.ReadToEnd() | ConvertFrom-Json } finally { $reader.Dispose() }
                $action = [string]$body.action
                if ($action -notin @('pause', 'play', 'up', 'down', 'mute', 'unmute')) {
                    Send-Json $context 400 @{ ok = $false; error = 'invalid_action' }
                    continue
                }
                switch ($action) {
                    'pause' { [Vox.AudioController]::PlayPause() }
                    'play' { [Vox.AudioController]::PlayPause() }
                    'up' { [Vox.AudioController]::ChangeVolume(0.10) }
                    'down' { [Vox.AudioController]::ChangeVolume(-0.10) }
                    'mute' { [Vox.AudioController]::SetMute($true) }
                    'unmute' { [Vox.AudioController]::SetMute($false) }
                }
                Send-Json $context 200 @{ ok = $true; action = $action; volume = [Vox.AudioController]::GetVolume(); muted = [Vox.AudioController]::GetMute() }
                Write-Host "$(Get-Date -Format 'HH:mm:ss') Comando ejecutado: $action"
                continue
            }
            Send-Json $context 404 @{ ok = $false; error = 'not_found' }
        } catch [System.IO.IOException] {
            break
        } catch {
            try { Send-Json $context 400 @{ ok = $false; error = 'invalid_request' } } catch { }
        }
    }
} catch {
    Write-Host ''
    Write-Host 'No se pudo iniciar Vox. Cerrar otras copias del ayudante y volver a intentar.' -ForegroundColor Red
    Write-Host $_.Exception.Message
} finally {
    if ($listener.IsListening) { $listener.Stop() }
    $listener.Close()
    Write-Host ''
    Write-Host 'El ayudante de Windows se detuvo.'
    if ($restartAfterUpdate) {
        # Only an update restart inherits this in-memory token; manual starts get a new one.
        $env:VOX_PAIRING_TOKEN = $token
        Start-Process -FilePath 'cmd.exe' -ArgumentList @('/c', ('"' + (Join-Path $PSScriptRoot 'Iniciar-Vox.cmd') + '"')) -WorkingDirectory $PSScriptRoot
        Remove-Item Env:VOX_PAIRING_TOKEN -ErrorAction SilentlyContinue
    } else {
        Read-Host 'Presiona Enter para cerrar'
    }
}
