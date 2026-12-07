# Creates a local Windows shortcut (FlowLedger.lnk) in the repository root
# pointing to scripts/launch-flowledger.vbs with the FlowLedger Fluent icon.
$ErrorActionPreference = "Stop"

$projectRoot = Split-Path -Parent $PSScriptRoot
$targetVbs = Join-Path $projectRoot "scripts\launch-flowledger.vbs"
$iconPath = Join-Path $projectRoot "src-tauri\icons\icon.ico"
$shortcutPath = Join-Path $projectRoot "FlowLedger.lnk"

$wsh = New-Object -ComObject WScript.Shell
$shortcut = $wsh.CreateShortcut($shortcutPath)
$shortcut.TargetPath = "wscript.exe"
$shortcut.Arguments = "`"$targetVbs`""
$shortcut.WorkingDirectory = $projectRoot
$shortcut.Description = "FlowLedger — Personal Expense & Cash-Flow Calculator"
if (Test-Path $iconPath) {
  $shortcut.IconLocation = "$iconPath,0"
}
$shortcut.Save()

Write-Host "Created local shortcut: $shortcutPath"
