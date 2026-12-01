param([string]$Destino)
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
if ($Destino) { node server/backup.mjs $Destino } else { node server/backup.mjs }
if ($LASTEXITCODE -ne 0) { throw 'Backup nao concluido.' }
