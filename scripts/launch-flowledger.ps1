# FlowLedger — Zero-Chrome Desktop Window Launcher (Option 1)
# Starts Vite dev server silently in the background, opens FlowLedger in a clean
# chromeless Windows 11 app window (isolated profile outside the repo, zero account sign-in),
# and shuts down Vite cleanly when the window closes.

$ErrorActionPreference = "Stop"

$projectRoot = Split-Path -Parent $PSScriptRoot
$appUrl = "http://localhost:1420"
$dataDir = Join-Path $projectRoot "data"
$logFile = Join-Path $dataDir "launcher.log"
$errLogFile = Join-Path $dataDir "launcher.err.log"

# Keep isolated app-window profile OUTSIDE the workspace so Vite never watches or locks it
$localAppBase = if ($env:LOCALAPPDATA) { $env:LOCALAPPDATA } else { $env:TEMP }
$profileDir = Join-Path $localAppBase "FlowLedger\app-profile"

if (-not (Test-Path $dataDir)) {
  New-Item -ItemType Directory -Path $dataDir -Force | Out-Null
}
if (-not (Test-Path $profileDir)) {
  New-Item -ItemType Directory -Path $profileDir -Force | Out-Null
}

function Show-ErrorBox([string]$message) {
  Add-Type -AssemblyName System.Windows.Forms
  [System.Windows.Forms.MessageBox]::Show(
    $message,
    "FlowLedger Launcher",
    [System.Windows.Forms.MessageBoxButtons]::OK,
    [System.Windows.Forms.MessageBoxIcon]::Error
  ) | Out-Null
}

function Test-ServerReady([string]$url) {
  $urls = @($url)
  if ($url -match "localhost") {
    $urls += ($url -replace "localhost", "127.0.0.1")
  }
  foreach ($u in $urls) {
    try {
      $req = [System.Net.HttpWebRequest]::Create($u)
      $req.Method = "GET"
      $req.Timeout = 300
      $req.ReadWriteTimeout = 300
      $resp = $req.GetResponse()
      $code = [int]$resp.StatusCode
      $resp.Close()
      if ($code -ge 200 -and $code -lt 500) { return $true }
    } catch {}
  }
  return $false
}

function Find-AppHost {
  # Prefer Chrome first: unlike Edge on Windows 11, Chrome never auto-signs into
  # your Windows Microsoft Account (WAM SSO) or auto-imports your browser profile.
  $chromeCandidates = @(
    "C:\Program Files\Google\Chrome\Application\chrome.exe",
    "C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
    (Join-Path $env:LOCALAPPDATA "Google\Chrome\Application\chrome.exe")
  )
  foreach ($exe in $chromeCandidates) {
    if ($exe -and (Test-Path $exe)) {
      return @{ Exe = $exe; Kind = "chrome" }
    }
  }

  $edgeCandidates = @(
    "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
    "C:\Program Files\Microsoft\Edge\Application\msedge.exe"
  )
  foreach ($exe in $edgeCandidates) {
    if (Test-Path $exe) {
      return @{ Exe = $exe; Kind = "edge" }
    }
  }
  return $null
}

$viteProc = $null
$startedByLauncher = $false

try {
  if (-not (Test-ServerReady $appUrl)) {
    $nodeCmd = Get-Command node -ErrorAction SilentlyContinue
    $nodeExe = if ($nodeCmd) { $nodeCmd.Source } elseif (Test-Path "C:\Program Files\nodejs\node.exe") { "C:\Program Files\nodejs\node.exe" } else { $null }
    if (-not $nodeExe) {
      Show-ErrorBox "Node.js was not found. Please install Node.js and try again."
      exit 1
    }

    $viteBin = Join-Path $projectRoot "node_modules\vite\bin\vite.js"
    if (-not (Test-Path $viteBin)) {
      Show-ErrorBox "Vite is not installed in node_modules. Run 'npm install' in $projectRoot first."
      exit 1
    }

    $viteProc = Start-Process `
      -FilePath $nodeExe `
      -ArgumentList "`"$viteBin`"" `
      -WorkingDirectory $projectRoot `
      -WindowStyle Hidden `
      -RedirectStandardOutput $logFile `
      -RedirectStandardError $errLogFile `
      -PassThru
    $startedByLauncher = $true

    # Poll rapidly (every 100ms, up to 15s) so the window opens as soon as Vite is ready
    $ready = $false
    for ($i = 0; $i -lt 150; $i++) {
      if ($viteProc.HasExited) {
        $errText = if (Test-Path $errLogFile) { Get-Content $errLogFile -Raw } else { "Unknown startup error." }
        Show-ErrorBox "FlowLedger dev server exited unexpectedly.`n`n$errText"
        exit 1
      }
      if (Test-ServerReady $appUrl) {
        $ready = $true
        break
      }
      Start-Sleep -Milliseconds 100
    }

    if (-not $ready) {
      Show-ErrorBox "Timed out waiting for FlowLedger server at $appUrl. Check $logFile for details."
      exit 1
    }
  }

  $hostInfo = Find-AppHost
  if (-not $hostInfo) {
    Show-ErrorBox "Neither Google Chrome nor Microsoft Edge was found to host the app window."
    exit 1
  }

  $windowArgs = @(
    "--app=$appUrl",
    "--user-data-dir=`"$profileDir`"",
    "--window-size=1360,880",
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-sync",
    "--disable-extensions",
    "--disable-background-networking"
  )

  if ($hostInfo.Kind -eq "edge") {
    $windowArgs += "--disable-features=msImplicitSignIn,msAutoImportAtFirstRun,msEdgeSidebarV2,msAccountConsistency"
  }

  $appProc = Start-Process -FilePath $hostInfo.Exe -ArgumentList $windowArgs -PassThru
  if ($appProc) {
    $appProc.WaitForExit()
  }
} finally {
  if ($startedByLauncher -and $viteProc -and (-not $viteProc.HasExited)) {
    try {
      Stop-Process -Id $viteProc.Id -Force -ErrorAction SilentlyContinue
    } catch {}
  }
}
