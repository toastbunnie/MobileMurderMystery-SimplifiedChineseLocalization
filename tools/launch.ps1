[CmdletBinding()]
param(
    [string]$GameDirectory,
    [string]$DataDirectory = (Join-Path $env:LOCALAPPDATA 'MobileMurderMystery-zh-CN'),
    [switch]$PrepareOnly
)

$ErrorActionPreference = 'Stop'
$gameTitle = 'Mobile Murder Mystery'
$appId = '4036110'

function Get-Sha256([string]$Path) {
    $stream = [IO.File]::OpenRead($Path)
    $sha = [Security.Cryptography.SHA256]::Create()
    try {
        return [BitConverter]::ToString($sha.ComputeHash($stream)).Replace('-', '')
    } finally {
        $sha.Dispose()
        $stream.Dispose()
    }
}

function Test-GameDirectory([string]$Directory) {
    if (!(Test-Path -LiteralPath (Join-Path $Directory 'Game.exe') -PathType Leaf)) {
        return $false
    }
    try {
        $config = Get-Content -LiteralPath (Join-Path $Directory 'package.json') -Encoding UTF8 -Raw | ConvertFrom-Json
        return $config.window.title -ceq $gameTitle
    } catch {
        return $false
    }
}

function Find-GameDirectory {
    $cursor = Get-Item -LiteralPath $PSScriptRoot
    while ($cursor) {
        if (Test-GameDirectory $cursor.FullName) { return $cursor.FullName }
        $cursor = $cursor.Parent
    }

    $steam = (Get-ItemProperty -LiteralPath 'HKCU:\Software\Valve\Steam' -ErrorAction SilentlyContinue).SteamPath
    if (!$steam) { return }
    $libraries = @($steam)
    $libraryList = Join-Path $steam 'steamapps\libraryfolders.vdf'
    if (Test-Path -LiteralPath $libraryList -PathType Leaf) {
        $text = Get-Content -LiteralPath $libraryList -Encoding UTF8 -Raw
        foreach ($item in [regex]::Matches($text, '"path"\s+"([^"]+)"')) {
            $libraries += $item.Groups[1].Value.Replace('\\', '\')
        }
    }
    foreach ($library in $libraries) {
        $candidate = Join-Path $library "steamapps\common\$gameTitle"
        if (Test-GameDirectory $candidate) { return $candidate }
    }
}

function Select-GameDirectory {
    Add-Type -AssemblyName System.Windows.Forms
    $dialog = New-Object Windows.Forms.FolderBrowserDialog
    try {
        $dialog.Description = '请选择 Mobile Murder Mystery 的游戏目录（含 Game.exe）'
        $dialog.ShowNewFolderButton = $false
        if ($dialog.ShowDialog() -eq [Windows.Forms.DialogResult]::OK) {
            return $dialog.SelectedPath
        }
    } finally {
        $dialog.Dispose()
    }
}

function Confirm-GameBuild($Manifest, [string]$Game) {
    $gameParent = Split-Path -Parent $Game
    if ((Split-Path -Leaf $gameParent) -eq 'common') {
        $appmanifest = Join-Path (Split-Path -Parent $gameParent) "appmanifest_$appId.acf"
        if (Test-Path -LiteralPath $appmanifest -PathType Leaf) {
            $metadata = Get-Content -LiteralPath $appmanifest -Encoding UTF8 -Raw
            $build = [regex]::Match($metadata, '"buildid"\s+"(\d+)"').Groups[1].Value
            if ($build -and $build -ne $Manifest.build) {
                throw "此补丁适用于 Steam Build $($Manifest.build)，当前版本是 $build。"
            }
        }
    }
    foreach ($file in $Manifest.files | Where-Object original) {
        $gameFile = Join-Path $Game $file.path
        if (!(Test-Path -LiteralPath $gameFile -PathType Leaf)) {
            throw "游戏目录缺少文件 $($file.path)。请在 Steam 验证游戏文件完整性。"
        }
        $hash = Get-Sha256 $gameFile
        if ($hash -ne $file.original -and $hash -ne $file.patched) {
            throw "游戏文件 $($file.path) 与适用版本不符。请在 Steam 验证游戏文件完整性。"
        }
    }
}

function Set-ChineseData([string]$Runtime) {
    $locale = 'Chinese(Simplified)'
    $utf8 = [Text.UTF8Encoding]::new($false)
    Add-Type -AssemblyName System.Web.Extensions
    $json = New-Object Web.Script.Serialization.JavaScriptSerializer
    $json.MaxJsonLength = [int]::MaxValue
    $translations = $json.DeserializeObject([IO.File]::ReadAllText((Join-Path $PSScriptRoot 'translations.json')))

    $languagesPath = Join-Path $Runtime 'data\Languages.tsv'
    $lines = [IO.File]::ReadAllLines($languagesPath)
    $header = $lines[0].Split([char]9)
    $column = [Array]::IndexOf($header, $locale)
    if ($column -eq -1) {
        $column = $header.Length
        $lines[0] += [string][char]9 + $locale
    }
    for ($index = 1; $index -lt $lines.Length; $index++) {
        if ([string]::IsNullOrWhiteSpace($lines[$index])) { continue }
        $cells = $lines[$index].Split([char]9)
        $key = $cells[0]
        if (!$translations.languages.ContainsKey($key)) { throw "语言表缺少译文 $key" }
        if ($column -eq $cells.Length) { $cells += $translations.languages[$key] }
        else { $cells[$column] = $translations.languages[$key] }
        $lines[$index] = $cells -join [char]9
    }
    $newline = [string][char]10
    [IO.File]::WriteAllText($languagesPath, (($lines -join $newline) + $newline), $utf8)

    foreach ($entry in $translations.database.GetEnumerator()) {
        $path = Join-Path $Runtime $entry.Key
        $data = $json.DeserializeObject([IO.File]::ReadAllText($path))
        foreach ($edit in $entry.Value) {
            $node = $data
            for ($index = 0; $index -lt $edit.path.Length - 1; $index++) {
                $node = $node[$edit.path[$index]]
            }
            $value = $edit.text
            if ($edit.ContainsKey('languageKey')) { $value = '\tl{' + $edit.languageKey + '}' }
            $node[$edit.path[-1]] = $value
        }
        [IO.File]::WriteAllText($path, $json.Serialize($data), $utf8)
    }

    $systemPath = Join-Path $Runtime 'data\System.json'
    $system = $json.DeserializeObject([IO.File]::ReadAllText($systemPath))
    if ($system.advanced.fallbackFonts -notmatch 'Microsoft YaHei') {
        $system.advanced.fallbackFonts = $system.advanced.fallbackFonts.Replace(', sans-serif', ', Microsoft YaHei, PingFang SC, SimHei, sans-serif')
        [IO.File]::WriteAllText($systemPath, $json.Serialize($system), $utf8)
    }

    $pluginPath = Join-Path $Runtime 'js\plugins.js'
    $config = [IO.File]::ReadAllText($pluginPath)
    $match = [regex]::Match($config, '(?s)\bvar\s+\$plugins\s*=\s*(?<plugins>\[.*\])\s*;\s*\z')
    if (!$match.Success) { throw '无法读取游戏的插件配置。' }
    $plugins = $json.DeserializeObject($match.Groups['plugins'].Value)
    $messageCore = $plugins | Where-Object { $_.name -ceq 'VisuMZ_1_MessageCore' }
    $localization = $json.DeserializeObject($messageCore.parameters['Localization:struct'])
    $languages = $json.DeserializeObject($localization['Languages:arraystr'])
    if ($locale -cnotin $languages) { $languages += $locale }
    $localization['Languages:arraystr'] = $json.Serialize($languages)
    $localization['DefaultLocale:str'] = $locale
    $messageCore.parameters['Localization:struct'] = $json.Serialize($localization)
    if (!$($plugins | Where-Object { $_.name -ceq 'MMM_ZhCNFonts' })) {
        $plugins += $json.DeserializeObject('{"name":"MMM_ZhCNFonts","status":true,"description":"Simplified Chinese font choices","parameters":{}}')
    }
    $plugins += $json.DeserializeObject('{"name":"MMM_ZhCNSaves","status":true,"description":"Shared game progress for the Chinese patch","parameters":{}}')
    $prefix = $config.Substring(0, $match.Groups['plugins'].Index)
    [IO.File]::WriteAllText($pluginPath, ($prefix + $json.Serialize($plugins) + ';' + [Environment]::NewLine), $utf8)
}

function New-GameView($Manifest, [string]$Game, [string]$Runtime, [string]$Save) {
    $staging = Join-Path (Split-Path -Parent $Runtime) ('.building-' + [Guid]::NewGuid().ToString('N'))
    $null = [IO.Directory]::CreateDirectory($staging)
    $links = New-Object 'System.Collections.Generic.List[string]'
    try {
        $rootFiles = @('Game.exe', 'notification_helper.exe', 'index.html', 'package.json', 'credits.html')
        Get-ChildItem -LiteralPath $Game -File | Where-Object {
            $_.Name -in $rootFiles -or $_.Extension -in @('.dll', '.pak', '.bin', '.dat')
        } | ForEach-Object {
            Copy-Item -LiteralPath $_.FullName -Destination (Join-Path $staging $_.Name)
        }

        $overlayFolders = @($Manifest.files + $Manifest.assets | ForEach-Object { ($_.path -split '/', 2)[0] } | Sort-Object -Unique)
        $assetFolders = @('audio', 'css', 'data', 'Dictionaries', 'effects', 'fonts', 'icon', 'img', 'js', 'locales', 'movies', 'swiftshader')
        foreach ($folder in ($assetFolders + $overlayFolders | Sort-Object -Unique)) {
            $source = Join-Path $Game $folder
            if (!(Test-Path -LiteralPath $source -PathType Container)) { continue }
            $target = Join-Path $staging $folder
            if ($folder -in $overlayFolders) {
                Copy-Item -LiteralPath $source -Destination $target -Recurse
            } else {
                $null = New-Item -ItemType Junction -Path $target -Target $source
                $links.Add($target)
            }
        }
        foreach ($file in $Manifest.assets) {
            $source = Join-Path $PSScriptRoot $file.path
            if ((Get-Sha256 $source) -ne $file.sha256) {
                throw "补丁文件校验失败 $($file.path)。请重新解压发布包。"
            }
            $target = Join-Path $staging $file.path
            $null = [IO.Directory]::CreateDirectory((Split-Path -Parent $target))
            Copy-Item -LiteralPath $source -Destination $target -Force
        }
        Set-ChineseData $staging

        $packagePath = Join-Path $staging 'package.json'
        $package = Get-Content -LiteralPath $packagePath -Encoding UTF8 -Raw | ConvertFrom-Json
        $package.name = 'mobile-murder-mystery-zh-cn'
        $package.window.title = "$gameTitle - 简体中文"
        [IO.File]::WriteAllText($packagePath, ($package | ConvertTo-Json -Depth 20), [Text.UTF8Encoding]::new($false))

        $saveLink = Join-Path $staging 'save'
        $null = New-Item -ItemType Junction -Path $saveLink -Target $Save
        $links.Add($saveLink)
        [IO.Directory]::Move($staging, $Runtime)
    } finally {
        if (Test-Path -LiteralPath $staging -PathType Container) {
            foreach ($link in $links) { [IO.Directory]::Delete($link) }
            $confirmed = [IO.Path]::GetFullPath($staging)
            if ((Split-Path -Parent $confirmed) -eq (Split-Path -Parent $Runtime) -and
                (Split-Path -Leaf $confirmed) -match '^\.building-[a-f0-9]{32}$') {
                Remove-Item -LiteralPath $confirmed -Recurse -Force
            }
        }
    }
}

try {
    $manifestPath = Join-Path $PSScriptRoot 'manifest.json'
    $manifest = Get-Content -LiteralPath $manifestPath -Encoding UTF8 -Raw | ConvertFrom-Json
    if ((Get-Sha256 (Join-Path $PSScriptRoot 'translations.json')) -ne $manifest.translations) {
        throw '译文校验失败。请重新解压发布包。'
    }
    if (!$GameDirectory) { $GameDirectory = Find-GameDirectory }
    if (!$GameDirectory -and !$PrepareOnly) {
        $GameDirectory = Select-GameDirectory
        if (!$GameDirectory) { exit 0 }
    }
    if (!$GameDirectory -or !(Test-GameDirectory $GameDirectory)) {
        throw '请选择 Steam 中 Mobile Murder Mystery 的游戏目录（含 Game.exe）。'
    }
    $game = (Get-Item -LiteralPath $GameDirectory).FullName
    $state = [IO.Path]::GetFullPath($DataDirectory).TrimEnd('\')
    if ($state.Equals($game, [StringComparison]::OrdinalIgnoreCase) -or
        $state.StartsWith($game + '\', [StringComparison]::OrdinalIgnoreCase)) {
        throw '运行目录需要位于 Steam 游戏目录之外。'
    }
    Confirm-GameBuild $manifest $game

    $sha = [Security.Cryptography.SHA256]::Create()
    try {
        $key = $game.ToUpperInvariant() + '|' + (Get-Sha256 $manifestPath)
        $revision = [BitConverter]::ToString($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($key))).Replace('-', '').Substring(0, 24).ToLowerInvariant()
    } finally {
        $sha.Dispose()
    }
    $runtimeRoot = Join-Path $state 'runtime'
    $runtime = Join-Path $runtimeRoot $revision
    $save = Join-Path $game 'save'
    $settings = Join-Path $state 'save'
    $profile = Join-Path $state 'profile'
    $null = [IO.Directory]::CreateDirectory($runtimeRoot)
    $null = [IO.Directory]::CreateDirectory($save)
    $null = [IO.Directory]::CreateDirectory($settings)

    $lock = New-Object Threading.Mutex($false, "MobileMurderMystery-zh-CN-$revision")
    try {
        try { $acquired = $lock.WaitOne([TimeSpan]::FromMinutes(2)) }
        catch [Threading.AbandonedMutexException] { $acquired = $true }
        if (!$acquired) { throw '另一个窗口正在准备中文版。请稍后再启动。' }
        try {
            if (!(Test-Path -LiteralPath $runtime -PathType Container)) {
                Write-Host '正在准备独立运行目录，首次启动需要一点时间…'
                New-GameView $manifest $game $runtime $save
            }
        } finally {
            $lock.ReleaseMutex()
        }
    } finally {
        $lock.Dispose()
    }

    if ($PrepareOnly) {
        Write-Output $runtime
    } else {
        $exe = Join-Path $runtime 'Game.exe'
        if (!(Test-Path -LiteralPath $exe -PathType Leaf)) {
            throw "中文版运行目录不完整。请关闭游戏后移走此目录，再双击脚本重建。 $runtime"
        }
        $original = Join-Path $game 'Game.exe'
        if (Get-Process -Name 'Game' -ErrorAction SilentlyContinue | Where-Object Path -EQ $original) {
            throw '请先退出正在运行的 Steam 版游戏，再启动中文版。'
        }
        $env:MMM_ZHCN_SETTINGS_DIR = $settings
        Start-Process -FilePath $exe -WorkingDirectory $runtime -ArgumentList ('--user-data-dir="{0}"' -f $profile)
    }
} catch {
    Write-Host $_.Exception.Message -ForegroundColor Red
    exit 1
}
