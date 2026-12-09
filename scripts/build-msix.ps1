# Packs the Windows release build (target\release\magnolia.exe, from
# `npm run tauri build` or the Release (Windows) workflow) as an MSIX
# package for the Microsoft Store, with src-tauri\windows\msix.
#
#   pwsh scripts/build-msix.ps1             release\store\Magnolia-x64.msix
#   pwsh scripts/build-msix.ps1 -Register   installs it from its folder
#                                           instead, to try on this PC
#
# The package is unsigned: the Store signs what it's given, so it's only
# for uploading to Partner Center, not for installing. To try it, use
# -Register, which needs Developer Mode (Settings > System > For
# developers). Remove it again with
#   Get-AppxPackage *Magnolia* | Remove-AppxPackage
#
# Until identity.json has the identity Partner Center gives Magnolia, the
# package has a test identity that the Store won't accept.
#
# Needs the Windows SDK's makeappx and makepri (GitHub's Windows machines
# have them; on a PC, install the Windows SDK).

param([switch]$Register)

$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$msix = Join-Path $root 'src-tauri\windows\msix'

# MSIX versions are four numbers; test builds (2.5.0-beta.1) aren't for the Store.
$version = (Get-Content (Join-Path $root 'package.json') -Raw | ConvertFrom-Json).version
if ($version -notmatch '^\d+\.\d+\.\d+$') {
  Write-Host "Version $version is a test build: no MSIX package."
  exit 0
}

$identity = Get-Content (Join-Path $msix 'identity.json') -Raw | ConvertFrom-Json
if (-not $identity.name -or -not $identity.publisher) {
  Write-Warning 'identity.json has no Partner Center identity yet: building a test package the Store will not accept.'
  $identity = [pscustomobject]@{
    name = 'Magnolia.Test'
    publisher = 'CN=Magnolia Test'
    publisherDisplayName = 'Magnolia Test'
  }
}

$exe = Join-Path $root 'target\release\magnolia.exe'
if (-not (Test-Path $exe)) { throw "No release build at $exe. Run npm run tauri build first." }

# makeappx and makepri from the newest Windows SDK.
$sdk = Get-ChildItem "${env:ProgramFiles(x86)}\Windows Kits\10\bin" -Directory -Filter '10.*' |
  Sort-Object { [version]$_.Name } -Descending |
  Where-Object { Test-Path (Join-Path $_.FullName 'x64\makeappx.exe') } |
  Select-Object -First 1
if (-not $sdk) { throw 'makeappx.exe not found: install the Windows SDK.' }
$makeappx = Join-Path $sdk.FullName 'x64\makeappx.exe'
$makepri = Join-Path $sdk.FullName 'x64\makepri.exe'

# The package's contents, laid out as they'll be installed. Tauri's
# resources (tauri.conf.json, bundle.resources) sit beside the executable.
$work = Join-Path $root 'target\msix'
$layout = Join-Path $work 'layout'
if (Test-Path $layout) { Remove-Item $layout -Recurse -Force }
New-Item $layout -ItemType Directory | Out-Null
Copy-Item $exe $layout
Copy-Item (Join-Path $root 'LICENSE'), (Join-Path $root 'THIRD-PARTY-LICENSES.txt') $layout
Copy-Item (Join-Path $msix 'Assets') $layout -Recurse

# Magnolia's languages, from its translations (en.json is en-US, and the
# Store's default, so it comes first).
$languages = @('en-US') + (Get-ChildItem (Join-Path $root 'src\renderer\locales') -Filter '*.json' |
  ForEach-Object { $_.BaseName } | Where-Object { $_ -ne 'en' } | Sort-Object)
$resources = ($languages | ForEach-Object { "    <Resource Language=`"$_`" />" }) -join "`r`n"

$manifest = (Get-Content (Join-Path $msix 'AppxManifest.xml') -Raw).
  Replace('{{NAME}}', $identity.name).
  Replace('{{PUBLISHER}}', [Security.SecurityElement]::Escape($identity.publisher)).
  Replace('{{PUBLISHER_DISPLAY_NAME}}', [Security.SecurityElement]::Escape($identity.publisherDisplayName)).
  Replace('{{VERSION}}', "$version.0").
  Replace('{{RESOURCES}}', $resources)
Set-Content (Join-Path $layout 'AppxManifest.xml') $manifest -Encoding utf8

# resources.pri lets Windows pick the right size of each image (the
# Assets' scale-200 and targetsize-NN versions). It names the same
# languages as the manifest, which the images serve for all of them.
$priconfig = Join-Path $work 'priconfig.xml'
& $makepri createconfig /cf $priconfig /dq ($languages -join '_') /o | Out-Null
if ($LASTEXITCODE) { throw "makepri createconfig failed ($LASTEXITCODE)" }
& $makepri new /pr $layout /cf $priconfig /of (Join-Path $layout 'resources.pri') /o | Out-Null
if ($LASTEXITCODE) { throw "makepri new failed ($LASTEXITCODE)" }

if ($Register) {
  Add-AppxPackage -Register (Join-Path $layout 'AppxManifest.xml')
  Write-Host "Installed Magnolia $version from $layout. It's in the Start menu, and magnolia.exe runs it from a command line."
  exit 0
}

$out = Join-Path $root 'release\store'
New-Item $out -ItemType Directory -Force | Out-Null
$package = Join-Path $out 'Magnolia-x64.msix'
& $makeappx pack /d $layout /p $package /o
if ($LASTEXITCODE) { throw "makeappx pack failed ($LASTEXITCODE)" }
Write-Host "Built $package (Magnolia $version, $($identity.name)). Upload it to Partner Center."
