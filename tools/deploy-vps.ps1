param(
  [string]$HostIp = "45.62.114.95",
  [string]$User = "root",
  [int]$Port = 22,
  [string]$RemoteDir = "/var/www/lucianyang"
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

Write-Host "[1/4] Building and verifying project..." -ForegroundColor Cyan
node tools/build.js
if ($LASTEXITCODE -ne 0) { throw "build.js failed" }
node tools/check-project.js
if ($LASTEXITCODE -ne 0) { throw "check-project.js failed" }

Write-Host "[2/4] Packaging production static bundle..." -ForegroundColor Cyan
$Stage = Join-Path $env:TEMP ("lucianyang-release-" + [DateTimeOffset]::UtcNow.ToUnixTimeSeconds())
$Archive = "$Stage.tar.gz"
New-Item -ItemType Directory -Force -Path $Stage | Out-Null

try {
  Copy-Item "index.html", "robots.txt", "sitemap.xml" $Stage
  Copy-Item -Recurse "dist" (Join-Path $Stage "dist")
  New-Item -ItemType Directory -Force -Path (Join-Path $Stage "scripts"), (Join-Path $Stage "styles"), (Join-Path $Stage "videos"), (Join-Path $Stage "audio") | Out-Null
  Copy-Item "scripts/work-carousel.js" (Join-Path $Stage "scripts/work-carousel.js")
  Copy-Item "styles/work-carousel.css" (Join-Path $Stage "styles/work-carousel.css")
  Copy-Item "videos/portrait-pixar-scrub-v3.mp4" (Join-Path $Stage "videos/portrait-pixar-scrub-v3.mp4")
  Copy-Item "audio/liquid-light-loop.mp3" (Join-Path $Stage "audio/liquid-light-loop.mp3")
  Copy-Item -Recurse "images" (Join-Path $Stage "images")
  Remove-Item -Recurse -Force -ErrorAction SilentlyContinue (Join-Path $Stage "images/works/_new2024"), (Join-Path $Stage "images/works/aigc")
  Copy-Item -Recurse "fonts" (Join-Path $Stage "fonts")
  Remove-Item -Force -ErrorAction SilentlyContinue (Join-Path $Stage "fonts/空心晴宋体-v2.00/SkyHeartClearSerifSC-Regular.ttf")

  tar -czf $Archive -C $Stage .
  $SizeMB = [math]::Round((Get-Item $Archive).Length / 1MB, 2)
  Write-Host "Archive ready: $SizeMB MB" -ForegroundColor Green

  Write-Host "[3/4] Uploading to ${User}@${HostIp}:${Port}..." -ForegroundColor Cyan
  scp -P $Port $Archive "${User}@${HostIp}:/tmp/lucianyang-release.tar.gz"
  if ($LASTEXITCODE -ne 0) { throw "scp upload failed" }

  Write-Host "[4/4] Extracting into $RemoteDir..." -ForegroundColor Cyan
  ssh -p $Port "${User}@${HostIp}" "mkdir -p $RemoteDir && find $RemoteDir -mindepth 1 -maxdepth 1 -exec rm -rf {} + && tar -xzf /tmp/lucianyang-release.tar.gz -C $RemoteDir && rm -f /tmp/lucianyang-release.tar.gz"
  if ($LASTEXITCODE -ne 0) { throw "remote extract failed" }

  Write-Host "Deploy complete -> https://www.lucianyang.cn/" -ForegroundColor Green
} finally {
  Remove-Item -Recurse -Force -ErrorAction SilentlyContinue $Stage, $Archive
}
