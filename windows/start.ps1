
param([ValidateRange(1024,65535)][int]$Port=9231,[string]$Dot='', [switch]$AttachOnly)
$ErrorActionPreference='Stop'
$node=(Get-Command node -ErrorAction Stop).Source
& $node -e 'if(+process.versions.node.split(".")[0]<22)process.exit(1)'
if($LASTEXITCODE){throw 'Node.js 22 or newer is required.'}
$root=Split-Path -Parent $PSScriptRoot
$state=Join-Path $env:LOCALAPPDATA 'OpenCodexWorkbench'
$pkg=Get-AppxPackage -Name OpenAI.Codex | Sort-Object Version -Descending | Select-Object -First 1
if(!$pkg){throw 'Install the official Windows desktop application first.'}
$targetUrl="http://127.0.0.1:$Port/json"
function Test-OwnedTarget {
  $conn=Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
  if(!$conn){return $false}
  $ids=@($conn|Select-Object -ExpandProperty OwningProcess -Unique)
  if($ids.Count -ne 1){throw 'Unexpected listener.'}
  $exe=(Get-CimInstance Win32_Process -Filter "ProcessId=$($ids[0])").ExecutablePath
  if(!$exe -or !$exe.StartsWith(($pkg.InstallLocation.TrimEnd('\')+'\'),[StringComparison]::OrdinalIgnoreCase)){throw 'Loopback port is not owned by the installed application.'}
  try{return [bool](@(Invoke-RestMethod -Uri $targetUrl -TimeoutSec 2)|Where-Object {$_.type -eq 'page' -and $_.url -eq 'app://-/index.html'})}catch{return $false}
}
if(!(Test-OwnedTarget)){
  if($AttachOnly){throw 'No compatible local desktop window is listening on the selected port.'}
  $existing=Get-CimInstance Win32_Process -Filter "Name = 'ChatGPT.exe'"|Where-Object {$_.ExecutablePath -like '*OpenAI.Codex*' -and $_.CommandLine -notmatch '--type='}
  if($existing){throw 'Save your work and quit the desktop app normally, then run this command again.'}
  $manifest=Get-AppxPackageManifest -Package $pkg.PackageFullName
  $app=@($manifest.Package.Applications.Application)|Where-Object {$_.Executable -replace '/','\' -eq 'app\ChatGPT.exe'}|Select-Object -First 1
  if(!$app){throw 'Cannot locate the registered app.'}
  if(!('WorkbenchLauncher.App' -as [type])){
    Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
namespace WorkbenchLauncher {
  [ComImport, Guid("2e941141-7f97-4756-ba1d-9decde894a3d"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IActivation { int ActivateApplication([MarshalAs(UnmanagedType.LPWStr)] string app, [MarshalAs(UnmanagedType.LPWStr)] string args, int options, out uint pid); }
  public static class App { public static uint Start(string id,string args) { var o=(IActivation)Activator.CreateInstance(Type.GetTypeFromCLSID(new Guid("45BA127D-10A8-46EA-8AB7-56EA9078943C"))); uint pid; int hr=o.ActivateApplication(id,args,0,out pid); if(hr!=0) Marshal.ThrowExceptionForHR(hr); return pid; } }
}
'@
  }
  $null=[WorkbenchLauncher.App]::Start("$($pkg.PackageFamilyName)!$($app.Id)","--remote-debugging-address=127.0.0.1 --remote-debugging-port=$Port")
  $deadline=(Get-Date).AddSeconds(25)
  do {Start-Sleep -Milliseconds 500;$ready=Test-OwnedTarget} until ($ready -or (Get-Date) -ge $deadline)
  if(!$ready){throw 'The desktop renderer has not exposed a compatible loopback target.'}
}
New-Item -ItemType Directory -Force -Path $state|Out-Null
$hostArgs=@((Join-Path $root 'src\native-host.mjs'),'--port',"$Port",'--state-dir',$state)
if($Dot){$hostArgs+=@('--dot',$Dot)}
Write-Host 'Open your Dot in the desktop app. Ctrl+C stops this enhancement.'
& $node @hostArgs
exit $LASTEXITCODE

