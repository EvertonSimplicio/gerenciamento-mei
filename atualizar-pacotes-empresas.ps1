$ErrorActionPreference='Stop'
$meiSource=$PSScriptRoot
$meiArchiveRoot='C:\Users\Everton\iCloudDrive\PC-Everton\Dev-2026\MEI'
$meiInstaller=Join-Path $meiArchiveRoot 'Instalador-MEI 2'
$meiRecovery=Join-Path $meiArchiveRoot 'RECUPERACAO-MEI-2026-11-04 2'
foreach($meiRequired in @((Join-Path $meiInstaller 'Installer.cs'),(Join-Path $meiRecovery 'assistente-restaurar.ps1'))){if(-not(Test-Path -LiteralPath $meiRequired)){throw "Pacote completo não encontrado: $meiRequired"}}
foreach($meiDir in @('components','lib','server','tests','dist','public')){
 Copy-Item -LiteralPath (Join-Path $meiSource $meiDir) -Destination (Join-Path $meiRecovery 'codigo-fonte') -Recurse -Force
}
foreach($meiFile in @('App.tsx','types.ts','index.tsx','index.html','index.css','constants.tsx','package.json','package-lock.json','tsconfig.json','vite.config.ts','vite-env.d.ts','MULTIPLAS-EMPRESAS.md')){
 Copy-Item -LiteralPath (Join-Path $meiSource $meiFile) -Destination (Join-Path $meiRecovery 'codigo-fonte') -Force
}
foreach($meiDir in @('server','dist')){Copy-Item -LiteralPath (Join-Path $meiSource $meiDir) -Destination (Join-Path $meiInstaller 'pacote') -Recurse -Force}
$meiSetup=Join-Path $meiInstaller 'pacote\setup.ps1'
(Get-Content -LiteralPath $meiSetup -Raw).Replace("version='1.0.1'","version='1.1.0'") | Set-Content -LiteralPath $meiSetup -Encoding UTF8
$meiInstructions=@'
GERENCIAMENTO MEI - VERSAO 1.1.0 - VARIOS CNPJs

1. Entre no app com seu e-mail e senha de sempre.
2. No topo, clique em Minhas empresas.
3. Clique em Adicionar empresa. Informe o nome e o CNPJ.
4. Clique em Cadastrar empresa.
5. Para trocar de empresa, use Empresa selecionada, no topo.
6. Em Relatorios, escolha o mes ou Ano completo e o ano.

Seus dados antigos continuam na primeira empresa. Cada nova empresa comeca vazia.
Contas, saldos, lancamentos, categorias e anotacoes ficam separados.
O backup completo do banco inclui TODAS as empresas.

Para recuperar em outro computador, use este instalador atualizado e seu backup mais recente.
Backups antigos de uma empresa tambem funcionam e sao convertidos automaticamente.
Nao use um instalador antigo para restaurar um banco com varias empresas.

Guarde uma copia completa deste pacote e backups recentes fora do computador.
'@
foreach($meiDestination in @($meiInstaller,$meiRecovery,(Join-Path $meiInstaller 'pacote'))){$meiInstructions | Set-Content -LiteralPath (Join-Path $meiDestination 'COMO-USAR-VARIOS-CNPJS.txt') -Encoding UTF8}
Copy-Item -LiteralPath 'C:\Users\Everton\AppData\Local\GerenciamentoMEI\backups\mei-2026-11-05T01-46-14-510Z-2c485e33.sqlite' -Destination (Join-Path $meiRecovery 'banco') -Force
Copy-Item -LiteralPath (Join-Path $meiSource 'tests\installer-restore.mjs') -Destination (Join-Path $meiInstaller 'testar-restauracao.mjs') -Force
$meiPayload=Join-Path $meiInstaller 'payload.zip'
Compress-Archive -Path (Join-Path $meiInstaller 'pacote\*') -DestinationPath $meiPayload -Force
$meiExe=Join-Path $meiInstaller 'Instalar-MEI.exe'
& 'C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe' /nologo /target:winexe /platform:x64 "/out:$meiExe" /reference:System.Windows.Forms.dll /reference:System.Drawing.dll /reference:System.IO.Compression.dll "/resource:$meiPayload,mei.payload.zip" (Join-Path $meiInstaller 'Installer.cs')
if($LASTEXITCODE -ne 0){throw 'Falha ao compilar instalador'}
Get-FileHash -LiteralPath $meiExe -Algorithm SHA256 | Format-List | Out-File -LiteralPath (Join-Path $meiInstaller 'SHA256-INSTALADOR.txt') -Encoding UTF8
Get-ChildItem -LiteralPath $meiRecovery -Recurse -File | Where-Object {$_.Name -ne 'SHA256.csv'} | ForEach-Object {
 [PSCustomObject]@{Arquivo=$_.FullName.Substring($meiRecovery.Length+1);SHA256=(Get-FileHash -LiteralPath $_.FullName -Algorithm SHA256).Hash}
} | Export-Csv -LiteralPath (Join-Path $meiRecovery 'SHA256.csv') -NoTypeInformation -Encoding UTF8
Write-Output 'Instalador-MEI 2 e RECUPERACAO-MEI-2026-11-04 2 atualizados para várias empresas.'
