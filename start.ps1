<#
一鍵啟動 demo。通常直接雙擊 demo.cmd / demo-pc1.cmd / demo-pc2.cmd 就好。

  .\start.ps1           單機全套(一台電腦就能 demo,手機連同一個 Wi-Fi 當 Eve)
  .\start.ps1 pc1       兩台電腦的 PC1(Substrate + Channel + Alice)
  .\start.ps1 pc2       兩台電腦的 PC2(Bob),會問 PC1 的 IP
  .\start.ps1 -Rebuild  強制重新建置前端

會自動:安裝缺的 Python 套件、建置前端(有改才建)、開瀏覽器。
#>
param(
    [ValidateSet("local", "pc1", "pc2")][string]$Mode = "local",
    [switch]$Rebuild
)
$ErrorActionPreference = "Continue"
Set-Location $PSScriptRoot

function Say($msg) { Write-Host "==> $msg" -ForegroundColor Cyan }
function Fail($msg) { Write-Host "!!  $msg" -ForegroundColor Red; exit 1 }

function Set-EnvValue($key, $value) {
    $path = Join-Path $PSScriptRoot ".env"
    $found = $false
    $lines = @(Get-Content $path -Encoding UTF8 | ForEach-Object {
        if ($_ -match "^$key=") { $found = $true; "$key=$value" } else { $_ }
    })
    if (-not $found) { $lines += "$key=$value" }
    [IO.File]::WriteAllLines($path, $lines, (New-Object Text.UTF8Encoding $false))
}

function Get-EnvValue($key) {
    $m = Select-String -Path (Join-Path $PSScriptRoot ".env") -Pattern "^$key=(.*)$" -Encoding UTF8
    if ($m) { return $m.Matches[0].Groups[1].Value.Trim() }
    return ""
}

$port = if ($Mode -eq "pc2") { 8002 } else { 8080 }
$urls = switch ($Mode) {
    "local" { @("http://localhost:8080/", "http://localhost:8001/") }
    "pc1"   { @("http://localhost:8080/", "http://localhost:8001/") }
    "pc2"   { @("http://localhost:8002/") }
}

# ---- 已經在跑就只開畫面
if (Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue) {
    Say "已經在執行了,直接開畫面(要重開請先關掉原本的視窗)"
    $urls | ForEach-Object { Start-Process $_ }
    exit 0
}

# ---- Python
if (-not (Get-Command python -ErrorAction SilentlyContinue)) { Fail "找不到 python,請先安裝 Python 3.12 以上" }
python -c "import fastapi, uvicorn, websockets, numpy, httpx, dotenv" 2>$null
if ($LASTEXITCODE -ne 0) {
    Say "安裝 Python 套件(第一次才會)"
    python -m pip install -r requirements.txt
    if ($LASTEXITCODE -ne 0) { Fail "pip install 失敗" }
}

# ---- 前端:沒建過或 web/src 有改過才建
$dist = Join-Path $PSScriptRoot "web\dist\index.html"
$needBuild = $Rebuild -or -not (Test-Path $dist)
if (-not $needBuild) {
    $built = (Get-Item $dist).LastWriteTime
    $newer = Get-ChildItem web\src, web\index.html, web\package.json -Recurse -File |
             Where-Object { $_.LastWriteTime -gt $built } | Select-Object -First 1
    $needBuild = [bool]$newer
}
if ($needBuild) {
    if (-not (Get-Command npm -ErrorAction SilentlyContinue)) { Fail "找不到 npm,請先安裝 Node.js 22 以上" }
    Say "建置前端"
    Push-Location web
    if (-not (Test-Path node_modules)) { npm ci; if ($LASTEXITCODE -ne 0) { Pop-Location; Fail "npm ci 失敗" } }
    npm run build
    $ok = $LASTEXITCODE -eq 0
    Pop-Location
    if (-not $ok) { Fail "前端建置失敗" }
}

# ---- 兩台電腦才需要 .env
if ($Mode -ne "local" -and -not (Test-Path .env)) {
    Copy-Item .env.example .env
    Say "已建立 .env(兩台電腦的 token 要一樣:都用預設值,或改完複製到另一台)"
}
if ($Mode -eq "pc2") {
    $cur = Get-EnvValue "CHANNEL_HOST"
    $ip = Read-Host "PC1 的 IP(PC1 視窗上會印;直接按 Enter 用 $cur)"
    if ($ip) {
        foreach ($k in "CHANNEL_HOST", "SUBSTRATE_HOST", "ALICE_HOST") { Set-EnvValue $k $ip.Trim() }
    }
}

# ---- 開瀏覽器(等伺服器起來)
Start-Job -ArgumentList $port, $urls -ScriptBlock {
    param($p, $u)
    for ($i = 0; $i -lt 120; $i++) {
        if (Get-NetTCPConnection -LocalPort $p -State Listen -ErrorAction SilentlyContinue) {
            $u | ForEach-Object { Start-Process $_ }
            return
        }
        Start-Sleep -Milliseconds 500
    }
} | Out-Null

Say "啟動中…Windows 跳出防火牆視窗請按「允許」(手機才連得到)"
switch ($Mode) {
    "local" { python -m core.runtime all }
    "pc1"   { python -m core.runtime pc1 }
    "pc2"   { python -m core.runtime bob }
}
