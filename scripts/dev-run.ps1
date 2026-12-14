# Sobe o core em modo desenvolvimento (next dev) usando um BANCO DE TESTE, para rodar o plugin de verdade.
#
#   powershell -NoProfile -File scripts\dev-link.ps1     # antes: liga o plugin ao core
#   powershell -NoProfile -File scripts\dev-run.ps1      # sobe em http://localhost:3100
#
# O banco vem de .env.teste na raiz deste repo (ignorado pelo git), uma linha: DATABASE_URL=postgresql://...
# Sem esse arquivo o script NAO sobe: assim ele nunca cai, por engano, no banco do .env do core. As outras variaveis
# (AUTH_SECRET etc.) continuam vindo do .env do core; o que esta definido aqui tem prioridade.
# Arquivo so em ASCII (PowerShell 5.1).
param(
  [string]$Core = (Join-Path (Split-Path -Parent (Split-Path -Parent $PSScriptRoot)) "venore-docks"),
  [string]$EnvFile = (Join-Path (Split-Path -Parent $PSScriptRoot) ".env.teste"),
  [int]$Port = 3100
)
$ErrorActionPreference = "Stop"
if (-not (Test-Path $EnvFile)) { throw "Falta $EnvFile com a linha DATABASE_URL=... do banco de teste." }
foreach ($line in Get-Content $EnvFile) {
  if ($line -match '^\s*([A-Z0-9_]+)\s*=\s*(.*)$') { Set-Item -Path "Env:$($Matches[1])" -Value $Matches[2].Trim().Trim('"') }
}
if (-not $env:DATABASE_URL) { throw "$EnvFile nao define DATABASE_URL." }
$dbHost = ([Uri]($env:DATABASE_URL -replace '^postgres(ql)?://', 'http://')).Host
Write-Host "[dev-run] banco: $dbHost"
Write-Host "[dev-run] http://localhost:$Port"
Set-Location (Resolve-Path $Core).Path
& npx next dev -p $Port
