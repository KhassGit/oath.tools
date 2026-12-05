param([string]$Python='python',[string]$ElectronZip='')
$ErrorActionPreference='Stop'
$root=Split-Path $PSScriptRoot
$build=Join-Path $root 'build'
$release=Join-Path $root 'release'
$stage=Join-Path $build ('stage-'+[guid]::NewGuid().ToString('N'))
$app=Join-Path $stage 'oath.tools'
New-Item -ItemType Directory -Force $build,$release,$app|Out-Null
try {
  function Check {if($LASTEXITCODE -ne 0){throw "Build command exited with $LASTEXITCODE"}}
  $installedItems = & $Python -c "import sys; sys.path.insert(0,sys.argv[1]); import catalog; print(catalog.item_dir() or '')" "$root/scanner"
  Check
  if($installedItems){ & $Python "$root/scripts/check_game_patch.py" (Split-Path $installedItems); Check }
  else { Write-Warning 'Game installation unavailable. Building with the reviewed bundled Wiki.' }
  $version='45.4.1'
  $archive="electron-v$version-win32-x64.zip"
  $url="https://github.com/electron/electron/releases/download/v$version"
  if(!$ElectronZip){$ElectronZip=Join-Path $build $archive;if(!(Test-Path $ElectronZip)){Invoke-WebRequest "$url/$archive" -OutFile $ElectronZip}}
  $checks=Join-Path $build 'SHASUMS256.txt'
  Invoke-WebRequest "$url/SHASUMS256.txt" -OutFile $checks
  $line=Get-Content $checks|Where-Object {$_ -match ('\s\*?'+[regex]::Escape($archive)+'$')}|Select-Object -First 1
  if(!$line -or (Get-FileHash $ElectronZip -Algorithm SHA256).Hash -ne $line.Split(' ')[0]){throw 'Electron archive checksum mismatch'}
  Expand-Archive -LiteralPath $ElectronZip -DestinationPath $app
  Rename-Item "$app/electron.exe" 'oath.tools.exe'
  Push-Location "$root/desktop"
  try{npm ci --ignore-scripts --no-audit --no-fund;Check;npm run build;Check}finally{Pop-Location}
  Push-Location "$root/desktop"
  try { node -e "require('rcedit')(process.argv[1],{icon:'public/oath.ico','version-string':{ProductName:'oath.tools',FileDescription:'oath.tools',OriginalFilename:'oath.tools.exe',InternalName:'oath.tools'}}).catch(e=>{console.error(e);process.exit(1)})" "$app/oath.tools.exe";Check } finally { Pop-Location }
  Push-Location "$root/desktop"
  try { & ./node_modules/.bin/esbuild.cmd updater-source.cjs --bundle --platform=node --external:electron --outfile=dist/updater.cjs;Check }finally{Pop-Location}
  $ui=Join-Path $app 'resources/app'
  New-Item -ItemType Directory $ui|Out-Null
  foreach($f in @('main.cjs','leagueSettings.cjs','wiki-data.cjs','local-game-art.cjs','official-game-art.cjs','officialGameArt.json','preload.cjs','package.json','uniqueDrops.json','dist','personal')){Copy-Item "$root/desktop/$f" $ui -Recurse}
  Copy-Item "$root/desktop/wiki-passive-channel.cjs" $ui
  New-Item -ItemType Directory "$ui/pricecheck"|Out-Null
  Copy-Item "$root/desktop/pricecheck/scanReport.cjs" "$ui/pricecheck"
  node -e "require(process.argv[1])" "$ui/pricecheck/scanReport.cjs";Check
  New-Item -ItemType Directory "$ui/guides"|Out-Null
  Copy-Item "$root/desktop/guides/passiveStatSourcesVersion.json" "$ui/guides"
  node -e "require(process.argv[1])" "$ui/wiki-passive-channel.cjs";Check
  Move-Item "$ui/dist/updater.cjs" "$ui/updater.cjs"
  Copy-Item "$root/scripts/app-update.yml" "$app/resources/app-update.yml"
  & $Python -m PyInstaller --onedir --console --noconfirm --name scanner --workpath "$build/py" --specpath $build --distpath "$app/resources" --add-data "$root/scanner/ocr.ps1;." --add-data "$root/desktop/guides/cubeItems.json;." "$root/scanner/service.py";Check
  # Exercise the actual frozen scanner before either Windows package is published.
  & "$app/resources/scanner/scanner.exe" --check-pricecheck-bundle "$root/scripts/fixtures";Check
  $licenses=Join-Path $app 'licenses'
  New-Item -ItemType Directory $licenses|Out-Null
  Copy-Item "$root/desktop/vendor/LICENSE.txt" "$licenses/Awakened-PoE-Trade.txt"
  foreach($pkg in @('vue','vue-i18n','@vue/shared','@vue/reactivity','@vue/runtime-core','@vue/runtime-dom','@intlify/shared','@intlify/core-base','@intlify/message-compiler','tailwindcss')){
    $lic=Get-ChildItem "$root/desktop/node_modules/$pkg" -Filter 'LICENSE*'|Select-Object -First 1
    if($lic){Copy-Item $lic.FullName "$licenses/$($pkg.Replace('/','-')).txt"}
  }
  $basePrefix=& $Python -c 'import sys;print(sys.base_prefix)'
  Get-ChildItem $basePrefix -Filter 'LICENSE*'|Copy-Item -Destination $licenses
  $site=& $Python -c 'import sysconfig;print(sysconfig.get_path("purelib"))'
  foreach($dist in (Get-ChildItem $site -Directory |Where-Object Name -Match '^(brotli|pillow|pyinstaller)-.*dist-info$')){
   $target=Join-Path $licenses $dist.Name;New-Item -ItemType Directory $target|Out-Null
   Get-ChildItem $dist.FullName|Where-Object Name -Match '^(LICENSE|COPYING)'|Copy-Item -Destination $target -Recurse
  }
  Copy-Item "$root/LICENSE","$root/README.md","$root/SOURCES.md" $app
  $zip=Join-Path $release 'oath.tools-Windows-x64.zip'
  & tar.exe -a -cf $zip -C $stage oath.tools;Check
  (Get-FileHash $zip -Algorithm SHA256).Hash.ToLower()+'  oath.tools-Windows-x64.zip'|Set-Content (Join-Path $release 'SHA256SUMS.txt') -Encoding ascii
  Write-Output $zip

  Push-Location "$root/desktop"
  try {
    & ./node_modules/.bin/electron-builder.cmd --win nsis --x64 --prepackaged $app --publish never
    Check
  } finally {Pop-Location}
  (Get-FileHash "$release/oath.tools-Setup.exe" -Algorithm SHA256).Hash.ToLower()+'  oath.tools-Setup.exe'|Add-Content "$release/SHA256SUMS.txt" -Encoding ascii
} finally {
  $stagePath=(Resolve-Path -LiteralPath $stage).Path
  if ((Split-Path -Parent $stagePath) -ne (Resolve-Path -LiteralPath $build).Path -or
      (Split-Path -Leaf $stagePath) -notmatch '^stage-[a-f0-9]{32}$' -or
      ((Get-Item -LiteralPath $stagePath).Attributes -band [IO.FileAttributes]::ReparsePoint)) {
    throw "Unexpected staging directory: $stagePath"
  }
  Remove-Item -LiteralPath $stagePath -Recurse -ErrorAction Stop
}
