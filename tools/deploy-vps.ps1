param(
  [string]$HostIp = $(if ($env:LUCIANYANG_VPS_HOST) { $env:LUCIANYANG_VPS_HOST } else { "45.62.114.95" }),
  [string]$User = "root",
  [int]$Port = 22,
  [string]$RemoteDir = "/var/www/lucianyang",
  [string]$IdentityFile = "$env:USERPROFILE\.ssh\bandwagon-2213656-ed25519"
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root
$SshKeyArgs = @()
if ($IdentityFile -and (Test-Path $IdentityFile)) {
  $SshKeyArgs = @("-i", $IdentityFile)
}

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
  Remove-Item -Force -ErrorAction SilentlyContinue (Join-Path $Stage "images/9999.png"), (Join-Path $Stage "images/头像.png")
  Remove-Item -Recurse -Force -ErrorAction SilentlyContinue (Join-Path $Stage "images/works/_new2024"), (Join-Path $Stage "images/works/aigc")
  Get-ChildItem -Recurse -File (Join-Path $Stage "images/works") | Where-Object { $_.Extension -in ".png", ".jpg", ".jpeg", ".mp4", ".psd", ".mov" } | Remove-Item -Force
  New-Item -ItemType Directory -Force -Path (Join-Path $Stage "fonts/空心晴宋体-v2.00"), (Join-Path $Stage "fonts/Inter"), (Join-Path $Stage "fonts/Instrument_Serif") | Out-Null
  Copy-Item "fonts/空心晴宋体-v2.00/SkyHeartClearSerifSC-Subset.woff2" (Join-Path $Stage "fonts/空心晴宋体-v2.00/")
  Copy-Item "fonts/Inter/Inter-Latin*.woff2" (Join-Path $Stage "fonts/Inter/")
  Copy-Item "fonts/Instrument_Serif/*.woff2" (Join-Path $Stage "fonts/Instrument_Serif/")

  tar -czf $Archive -C $Stage .
  $SizeMB = [math]::Round((Get-Item $Archive).Length / 1MB, 2)
  Write-Host "Archive ready: $SizeMB MB" -ForegroundColor Green

  Write-Host "[3/4] Uploading to ${User}@${HostIp}:${Port}..." -ForegroundColor Cyan
  & scp @SshKeyArgs -P $Port $Archive "${User}@${HostIp}:/tmp/lucianyang-release.tar.gz"
  if ($LASTEXITCODE -ne 0) { throw "scp upload failed" }

  Write-Host "[4/4] Extracting atomically into $RemoteDir..." -ForegroundColor Cyan
  $RemoteCmd = "set -e; NEXT='${RemoteDir}.next'; PREV='${RemoteDir}.prev'; rm -rf `"`$NEXT`" `"`$PREV`"; mkdir -p `"`$NEXT`"; tar -xzf /tmp/lucianyang-release.tar.gz -C `"`$NEXT`"; rm -f /tmp/lucianyang-release.tar.gz; chgrp -R nginx `"`$NEXT`" 2>/dev/null || true; chmod -R a+rX `"`$NEXT`"; if [ -d '$RemoteDir' ]; then mv '$RemoteDir' `"`$PREV`"; fi; mv `"`$NEXT`" '$RemoteDir'; rm -rf `"`$PREV`""
  & ssh @SshKeyArgs -p $Port "${User}@${HostIp}" $RemoteCmd
  if ($LASTEXITCODE -ne 0) { throw "remote extract failed" }

  Write-Host "Deploy complete -> https://www.lucianyang.cn/" -ForegroundColor Green
} finally {
  Remove-Item -Recurse -Force -ErrorAction SilentlyContinue $Stage, $Archive
}
