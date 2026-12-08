$ErrorActionPreference = 'Stop'
$compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework\v4.0.30319\csc.exe'
if (-not (Test-Path -LiteralPath $compiler)) {
    throw '.NET Framework C# compiler not found.'
}
$projectRoot = Split-Path -Parent $PSScriptRoot
$output = Join-Path $projectRoot 'dist'
New-Item -ItemType Directory -Force -Path $output | Out-Null
$launcher = Join-Path $output 'HohoAttendance.exe'
$setup = Join-Path $output 'HohoAttendance-Setup.exe'
$icon = Join-Path $PSScriptRoot 'attendance.ico'
$urlFile = Join-Path $PSScriptRoot 'server-url.local'
if (-not (Test-Path -LiteralPath $urlFile)) {
    throw 'Create windows-installer\server-url.local containing the server URL before building.'
}
$serverUrl = [IO.File]::ReadAllText($urlFile).Trim()
$uri = $null
if (-not [Uri]::TryCreate($serverUrl, [UriKind]::Absolute, [ref]$uri) -or
    $uri.Scheme -notin @('http', 'https') -or $uri.UserInfo -or $uri.Fragment) {
    throw 'The server URL must be an absolute HTTP or HTTPS URL without credentials or a fragment.'
}

& $compiler /nologo /target:winexe /codepage:65001 "/out:$launcher" "/win32icon:$icon" "/resource:$urlFile,ServerUrl" /reference:System.Windows.Forms.dll (Join-Path $PSScriptRoot 'EdgeLauncher.cs')
if ($LASTEXITCODE -ne 0) { throw 'Launcher compilation failed.' }
& $compiler /nologo /target:winexe /codepage:65001 "/out:$setup" "/win32icon:$icon" "/resource:$icon,Attendance.ico" "/resource:$launcher,HohoAttendance.exe" /reference:System.Windows.Forms.dll /main:Setup (Join-Path $PSScriptRoot 'Setup.cs') (Join-Path $PSScriptRoot 'EdgeLauncher.cs')
if ($LASTEXITCODE -ne 0) { throw 'Installer compilation failed.' }
$downloadDirectory = Join-Path $projectRoot 'public\file'
New-Item -ItemType Directory -Force -Path $downloadDirectory | Out-Null
$download = Join-Path $downloadDirectory 'HohoAttendance-Setup.exe'
Copy-Item -LiteralPath $setup -Destination $download -Force
Write-Output "Installer: $setup"
Write-Output "Download: $download"
