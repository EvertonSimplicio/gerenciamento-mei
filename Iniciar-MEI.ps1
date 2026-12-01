$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { throw 'Instale Node.js 24 ou superior.' }
$version = & node -p 'process.versions.node.split(".")[0]'
if ([int]$version -lt 24) { throw 'Use Node.js 24 ou superior.' }
if (-not (Test-Path node_modules)) {
  npm ci
  if ($LASTEXITCODE -ne 0) { throw 'Falha ao instalar as dependencias.' }
}
npm run build
if ($LASTEXITCODE -ne 0) { throw 'Falha ao preparar o aplicativo.' }
Write-Host 'Aplicativo: http://127.0.0.1:3000'
Write-Host ('Banco: ' + (Join-Path $PSScriptRoot '.data\mei.sqlite'))
Write-Host 'Mantenha esta janela aberta. Para parar, pressione Ctrl+C.'
npm start
