$ErrorActionPreference = 'Stop'
$meiMutex = New-Object System.Threading.Mutex($false, 'Local\GerenciamentoMEI-Publico')
if (-not $meiMutex.WaitOne(0)) { $meiMutex.Dispose(); exit }
$meiApp = $null
$meiTunnel = $null
try {
    Set-Location $PSScriptRoot
    $meiRoot = Join-Path $env:LOCALAPPDATA 'GerenciamentoMEI'
    $meiLogs = Join-Path $PSScriptRoot '.data\logs'
    $meiNode = (Get-Command node.exe -ErrorAction Stop).Source
    $meiCloudflared = (Get-Command cloudflared.exe -ErrorAction SilentlyContinue).Source
    if (-not $meiCloudflared) {
        $meiCloudflared = @(
            (Join-Path ${env:ProgramFiles(x86)} 'cloudflared\cloudflared.exe'),
            (Join-Path $env:ProgramFiles 'cloudflared\cloudflared.exe')
        ) | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
    }
    if (-not $meiCloudflared) { throw 'Instale o Cloudflared antes de iniciar o acesso publico.' }
    New-Item -ItemType Directory -Path $meiLogs -Force | Out-Null
    $meiSecret = (Get-Content (Join-Path $meiRoot 'tunnel-token.dpapi') -Raw).Trim() | ConvertTo-SecureString
    $meiCredential = New-Object System.Management.Automation.PSCredential('tunnel', $meiSecret)
    $env:PORT = '3003'
    $env:MEI_PUBLIC_ORIGIN = 'https://gerenciamentomei.com.br'
    $env:MEI_DB_PATH = Join-Path $PSScriptRoot '.data\mei.sqlite'
    while ($true) {
        if ($null -eq $meiApp -or $meiApp.HasExited) {
            Remove-Item Env:TUNNEL_TOKEN -ErrorAction SilentlyContinue
            $meiApp = Start-Process -FilePath $meiNode -ArgumentList 'server/index.mjs' -WorkingDirectory $PSScriptRoot -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $meiLogs 'app.log') -RedirectStandardError (Join-Path $meiLogs 'app-error.log')
        }
        if ($null -eq $meiTunnel -or $meiTunnel.HasExited) {
            $env:TUNNEL_TOKEN = $meiCredential.GetNetworkCredential().Password
            try {
                $meiTunnel = Start-Process -FilePath $meiCloudflared -ArgumentList 'tunnel --no-autoupdate run' -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $meiLogs 'tunnel.log') -RedirectStandardError (Join-Path $meiLogs 'tunnel-error.log')
            } finally { Remove-Item Env:TUNNEL_TOKEN -ErrorAction SilentlyContinue }
        }
        Start-Sleep -Seconds 10
    }
} finally {
    foreach ($meiChild in @($meiApp, $meiTunnel)) {
        if ($null -ne $meiChild -and -not $meiChild.HasExited) { Stop-Process -Id $meiChild.Id -ErrorAction SilentlyContinue }
    }
    $meiMutex.ReleaseMutex()
    $meiMutex.Dispose()
}
