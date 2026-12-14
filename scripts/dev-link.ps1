# Liga este repositorio ao core para rodar o plugin de verdade em desenvolvimento (next dev), e desfaz depois.
#
#   powershell -NoProfile -File scripts\dev-link.ps1            # liga (ou ressincroniza, se ja estava ligado)
#   powershell -NoProfile -File scripts\dev-link.ps1 -Unlink    # desfaz e devolve o core ao estado anterior
#
# Ligar = copiar este repo para node_modules\@venore\plugin-fem-patrimonio do core (copia real: o bundler do Next
# nao segue atalho para fora da pasta do projeto), declarar a dependencia no package.json do core e regenerar os
# registros. Depois de editar o plugin, rode de novo sem parametros para ressincronizar a copia.
#
# O package.json e o lock do core ficam guardados em %TEMP% e voltam no -Unlink. NUNCA commitar o core ligado.
# Nao toca em banco. Arquivo so em ASCII (PowerShell 5.1).
param(
  [string]$Core = (Join-Path (Split-Path -Parent (Split-Path -Parent $PSScriptRoot)) "venore-docks"),
  [switch]$Unlink
)
$ErrorActionPreference = "Continue"
$Plugin = Split-Path -Parent $PSScriptRoot
$Core = (Resolve-Path $Core).Path
$PackageName = "plugin-fem-patrimonio"
$target = Join-Path $Core "node_modules\@venore\$PackageName"
$bakPkg = Join-Path $env:TEMP "dev-link-patrimonio-package.json.bak"
$bakLock = Join-Path $env:TEMP "dev-link-patrimonio-package-lock.json.bak"

Push-Location $Core
try {
  if ($Unlink) {
    if (-not (Test-Path $bakPkg)) { Write-Host "[dev-link] nada para desfazer (sem backup em $env:TEMP)."; exit 0 }
    $item = Get-Item $target -Force -ErrorAction SilentlyContinue
    if ($item) {
      if ($item.LinkType -eq "Junction") { $item.Delete() } else { Remove-Item -Recurse -Force $target }
    }
    Copy-Item $bakPkg (Join-Path $Core "package.json") -Force
    Copy-Item $bakLock (Join-Path $Core "package-lock.json") -Force
    Remove-Item $bakPkg, $bakLock -Force
    npm run gen:registries 2>&1 | Out-Null
    Write-Host "[dev-link] desfeito. Core como antes."
    exit 0
  }

  # O backup e feito uma vez so: ligar de novo nao pode guardar por cima o package.json ja alterado.
  if (-not (Test-Path $bakPkg)) {
    Copy-Item (Join-Path $Core "package.json") $bakPkg -Force
    Copy-Item (Join-Path $Core "package-lock.json") $bakLock -Force
  }
  $item = Get-Item $target -Force -ErrorAction SilentlyContinue
  if ($item -and $item.LinkType -eq "Junction") { $item.Delete() }
  New-Item -ItemType Directory -Force $target | Out-Null
  robocopy $Plugin $target /MIR /XD node_modules .git .next /XF .env .env.* /NFL /NDL /NJH /NJS | Out-Null
  if ($LASTEXITCODE -ge 8) { throw "robocopy falhou ($LASTEXITCODE)." }
  npm pkg set "dependencies.@venore/$PackageName=file:$($Plugin -replace '\\', '/')" | Out-Null
  $out = npm run gen:registries 2>&1 | Out-String
  if ($LASTEXITCODE -ne 0) { Write-Host $out; throw "gen:registries falhou." }
  Write-Host "[dev-link] ligado: $target"
  Write-Host "[dev-link] para desfazer: powershell -NoProfile -File scripts\dev-link.ps1 -Unlink"
}
finally {
  Pop-Location
}
