$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
$cloudflared = 'C:\Program Files (x86)\cloudflared\cloudflared.exe'
if (-not (Test-Path -LiteralPath $cloudflared)) { throw 'Cloudflared nao encontrado.' }
if (Get-NetTCPConnection -LocalPort 3002 -State Listen -ErrorAction SilentlyContinue) { throw 'O acesso publico ja esta em execucao na porta 3002. Encerre a instancia anterior antes de gerar outro link.' }
if (-not (Test-Path dist/index.html)) { npm run build; if ($LASTEXITCODE -ne 0) { throw 'Falha ao compilar.' } }
$runId = [guid]::NewGuid().ToString('N')
$log = Join-Path $env:TEMP "mei-tunnel-$runId.log"
$out = Join-Path $env:TEMP "mei-tunnel-$runId.out"
$tunnel = Start-Process -FilePath $cloudflared -ArgumentList 'tunnel --url http://127.0.0.1:3002 --no-autoupdate' -WindowStyle Hidden -RedirectStandardError $log -RedirectStandardOutput $out -PassThru
$oldPort = $env:PORT
$oldOrigin = $env:MEI_PUBLIC_ORIGIN
try {
  $publicUrl = $null
  for ($i=0; $i -lt 60; $i++) {
    if ($tunnel.HasExited) { throw 'O tunel nao iniciou. Confira a conexao com a internet.' }
    if (Test-Path -LiteralPath $log) {
      $content = Get-Content -LiteralPath $log -Raw
      if ($content -match 'https://[a-z0-9-]+\.trycloudflare\.com') { $publicUrl=$matches[0]; break }
    }
    Start-Sleep -Seconds 1
  }
  if (-not $publicUrl) { throw 'A Cloudflare nao forneceu um endereco dentro do prazo.' }
  $env:PORT='3002'
  $env:MEI_PUBLIC_ORIGIN=$publicUrl
  Write-Host "LINK PUBLICO TEMPORARIO: $publicUrl"
  Write-Host 'Compartilhe somente com as pessoas desejadas. Cada pessoa usa sua propria conta.'
  Write-Host 'O computador deve ficar ligado. Este link termina ao fechar esta janela.'
  Write-Host 'Ao executar novamente, o endereco muda. Ctrl+C encerra o acesso.'
  node server/index.mjs
} finally {
  $env:PORT=$oldPort
  $env:MEI_PUBLIC_ORIGIN=$oldOrigin
  if (-not $tunnel.HasExited) { Stop-Process -Id $tunnel.Id -ErrorAction SilentlyContinue }
}
