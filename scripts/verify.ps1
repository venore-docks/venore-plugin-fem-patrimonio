# Verifica o plugin (testes unitarios + typecheck + lint) contra o core. O plugin nao roda sozinho: o typecheck e o
# lint precisam que o core enxergue este repositorio como `@venore/plugin-fem-patrimonio`.
#
#   powershell -NoProfile -File scripts\verify.ps1                 # tudo
#   powershell -NoProfile -File scripts\verify.ps1 -Only tests     # so uma etapa: tests | tsc | lint
#
# O script aponta um junction de node_modules do core para este repo, declara a dependencia num package.json
# temporario, roda as etapas e SEMPRE devolve o core ao estado anterior (junctions removidos, package.json e lock
# restaurados de backup, registros regenerados). Um mutex global (o mesmo dos outros plugins) impede duas ao mesmo tempo no
# core. Nunca roda build, nunca toca banco.
param(
  [string]$Plugin = (Split-Path -Parent $PSScriptRoot),
  [string]$Core = (Join-Path (Split-Path -Parent (Split-Path -Parent $PSScriptRoot)) "venore-docks"),
  [ValidateSet("all", "tests", "tsc", "lint")][string]$Only = "all",
  [int]$WaitMinutes = 20
)
# "Continue" de proposito: no Windows PowerShell 5.1, com "Stop" qualquer aviso que o npx escreve no stderr (e que
# redirecionamos com 2>&1) vira erro terminante. O que PRECISA parar leva -ErrorAction Stop explicito.
$ErrorActionPreference = "Continue"
$Plugin = (Resolve-Path $Plugin).Path
$Core = (Resolve-Path $Core).Path
$PackageName = "plugin-fem-patrimonio"

$mutex = New-Object System.Threading.Mutex($false, "Global\venore-colabora-verify")
Write-Host "[verify] aguardando a vez..."
if (-not $mutex.WaitOne([TimeSpan]::FromMinutes($WaitMinutes))) { throw "Nao consegui a vez em $WaitMinutes min." }
Write-Host "[verify] plugin: $Plugin"
Write-Host "[verify] core:   $Core"

$scope = Join-Path $Core "node_modules\@venore"
$link = Join-Path $scope $PackageName
$renamed = $false
$pluginNm = Join-Path $Plugin "node_modules"
$createdPluginNm = $false
$tmpPkg = Join-Path $env:TEMP "verify-patrimonio-package.json.bak"
$tmpLock = Join-Path $env:TEMP "verify-patrimonio-package-lock.json.bak"
$logDir = Join-Path $env:TEMP "verify-patrimonio"
New-Item -ItemType Directory -Force $logDir | Out-Null
$results = @{}

try {
  Push-Location $Core
  Copy-Item (Join-Path $Core "package.json") $tmpPkg -Force
  Copy-Item (Join-Path $Core "package-lock.json") $tmpLock -Force

  # 1) tira do caminho uma instalacao real do plugin, se houver, e aponta o junction para este repo.
  $item = Get-Item $link -Force -ErrorAction SilentlyContinue
  if ($item) {
    if ($item.LinkType -eq "Junction") { $item.Delete() }
    else { Rename-Item $link "$PackageName.__verify_bak" -ErrorAction Stop; $renamed = $true }
  }
  New-Item -ItemType Junction -Path $link -Target $Plugin -ErrorAction Stop | Out-Null
  if (-not (Test-Path $pluginNm)) {
    New-Item -ItemType Junction -Path $pluginNm -Target (Join-Path $Core "node_modules") | Out-Null
    $createdPluginNm = $true
  }

  # 2) dependencia so no package.json temporario; os registros do core passam a incluir o plugin.
  npm pkg set "dependencies.@venore/$PackageName=file:$($Plugin -replace '\\', '/')" | Out-Null
  $out = npm run gen:registries 2>&1 | Out-String
  if ($LASTEXITCODE -ne 0) { $results.registros = "FALHOU`n$out" }

  $env:CORE_DIR = $Core
  if ($Only -in @("all", "tests")) {
    Write-Host "[verify] testes..."
    $out = npx vitest run --config (Join-Path $Plugin "tests\vitest.unit.config.ts") --reporter=dot 2>&1 | Out-String
    $code = $LASTEXITCODE
    Set-Content -Path (Join-Path $logDir "tests.log") -Value $out -Encoding UTF8
    $summary = ($out -split "`n" | Select-String -Pattern "Tests |Test Files|FAIL|Error" | Select-Object -First 40) -join "`n"
    $results.tests = if ($code -eq 0) { "OK`n$summary" } else { "FALHOU`n$summary" }
  }
  if ($Only -in @("all", "tsc")) {
    Write-Host "[verify] tsc..."
    $out = npx tsc --noEmit 2>&1 | Out-String
    $code = $LASTEXITCODE
    Set-Content -Path (Join-Path $logDir "tsc.log") -Value $out -Encoding UTF8
    $head = ($out -split "`n" | Select-Object -First 80) -join "`n"
    $results.tsc = if ($code -eq 0) { "OK" } else { "FALHOU`n$head" }
  }
  if ($Only -in @("all", "lint")) {
    Write-Host "[verify] lint..."
    $copy = Join-Path $Core ("src\plugins\_lint-patrimonio-" + [guid]::NewGuid().ToString("N").Substring(0, 8))
    New-Item -ItemType Directory -Force $copy | Out-Null
    robocopy $Plugin $copy /E /XD node_modules .git .next /XF .env .env.* /NFL /NDL /NJH /NJS | Out-Null
    $out = npx eslint $copy 2>&1 | Out-String
    $code = $LASTEXITCODE
    Remove-Item -Recurse -Force $copy
    Set-Content -Path (Join-Path $logDir "lint.log") -Value $out -Encoding UTF8
    $head = ($out -split "`n" | Select-Object -First 80) -join "`n"
    $results.lint = if ($code -eq 0) { "OK" } else { "FALHOU`n$head" }
  }
}
finally {
  try {
    if ((Get-Item $link -Force -ErrorAction SilentlyContinue).LinkType -eq "Junction") { (Get-Item $link -Force).Delete() }
    if ($renamed) { Rename-Item (Join-Path $scope "$PackageName.__verify_bak") $PackageName }
    if ($createdPluginNm -and (Get-Item $pluginNm -Force -ErrorAction SilentlyContinue).LinkType -eq "Junction") { (Get-Item $pluginNm -Force).Delete() }
    if (Test-Path $tmpPkg) { Copy-Item $tmpPkg (Join-Path $Core "package.json") -Force }
    if (Test-Path $tmpLock) { Copy-Item $tmpLock (Join-Path $Core "package-lock.json") -Force }
    npm run gen:registries 2>&1 | Out-Null
  }
  finally {
    Pop-Location
    $mutex.ReleaseMutex()
  }
}

Write-Host ""
Write-Host "================ VERIFY ================"
foreach ($key in @("registros", "tests", "tsc", "lint")) { if ($results.ContainsKey($key)) { Write-Host "[$key] $($results[$key])" } }
Write-Host "Saida completa de cada etapa: $logDir"
if (($results.Values | Where-Object { $_ -notlike "OK*" }).Count -gt 0) { exit 1 }
exit 0
