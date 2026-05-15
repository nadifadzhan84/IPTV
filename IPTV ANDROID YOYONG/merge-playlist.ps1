param(
    [string]$PrimarySource = (Join-Path $PSScriptRoot "IPTV INDONESIA.m3u"),
    [string]$SecondarySource = "https://raw.githubusercontent.com/DinasKegelapanKotaKonoha/romlah-gunadi/refs/heads/main/romlah-world-cup.m3u",
    [string]$Destination = (Join-Path $PSScriptRoot "playlist.m3u")
)

$ErrorActionPreference = "Stop"

function Get-PlaylistText {
    param([string]$Source)

    if ($Source -match "^https?://") {
        return (Invoke-WebRequest -Uri $Source -UseBasicParsing).Content
    }

    return Get-Content -LiteralPath $Source -Raw
}

function Get-PlaylistHeader {
    param([string]$Text)

    foreach ($line in ($Text -split "\r?\n")) {
        $trimmed = $line.Trim()
        if ($trimmed.StartsWith("#EXTM3U", [System.StringComparison]::OrdinalIgnoreCase)) {
            return $trimmed
        }
    }

    return "#EXTM3U"
}

function Get-HeaderAttribute {
    param(
        [string]$Header,
        [string[]]$Names
    )

    foreach ($name in $Names) {
        $pattern = '(?i)(?:^|\s)' + [regex]::Escape($name) + '="([^"]*)"'
        $match = [regex]::Match($Header, $pattern)
        if ($match.Success) {
            return $match.Groups[1].Value
        }
    }

    return ""
}

function Get-UniqueCsvValues {
    param([string[]]$Values)

    $seen = New-Object 'System.Collections.Generic.HashSet[string]' ([System.StringComparer]::OrdinalIgnoreCase)
    $items = New-Object 'System.Collections.Generic.List[string]'

    foreach ($value in $Values) {
        foreach ($part in ($value -split ",")) {
            $trimmed = $part.Trim()
            if ($trimmed -and $seen.Add($trimmed)) {
                [void]$items.Add($trimmed)
            }
        }
    }

    return $items.ToArray()
}

function Get-PlaylistBlocks {
    param([string]$Text)

    $lines = $Text -split "\r?\n"
    $blocks = New-Object 'System.Collections.Generic.List[string]'
    $pending = New-Object 'System.Collections.Generic.List[string]'
    $current = $null

    foreach ($line in $lines) {
        $trimmed = $line.Trim()
        if (-not $trimmed) {
            continue
        }

        if ($trimmed.StartsWith("#EXTM3U", [System.StringComparison]::OrdinalIgnoreCase)) {
            continue
        }

        if ($trimmed.StartsWith("#EXTINF", [System.StringComparison]::OrdinalIgnoreCase)) {
            $current = New-Object 'System.Collections.Generic.List[string]'
            foreach ($meta in $pending) {
                [void]$current.Add($meta)
            }
            $pending.Clear()
            [void]$current.Add($trimmed)
            continue
        }

        if ($trimmed.StartsWith("#")) {
            if ($null -ne $current) {
                [void]$current.Add($trimmed)
            } else {
                [void]$pending.Add($trimmed)
            }
            continue
        }

        if ($trimmed -match "^(https?|rtmp|rtsp|udp|mms|file)://") {
            if ($null -ne $current) {
                [void]$current.Add($trimmed)
                [void]$blocks.Add([string]::Join("`r`n", $current))
                $current = $null
            }
            $pending.Clear()
        }
    }

    return $blocks.ToArray()
}

function Merge-Blocks {
    param(
        [string[]]$First,
        [string[]]$Second
    )

    $seen = New-Object 'System.Collections.Generic.HashSet[string]' ([System.StringComparer]::Ordinal)
    $merged = New-Object 'System.Collections.Generic.List[string]'

    foreach ($block in ($First + $Second)) {
        if ($block -and $seen.Add($block)) {
            [void]$merged.Add($block)
        }
    }

    return $merged.ToArray()
}

function Get-ExtInfIndex {
    param([string[]]$Lines)

    for ($i = 0; $i -lt $Lines.Count; $i++) {
        if ($Lines[$i].Trim().StartsWith("#EXTINF", [System.StringComparison]::OrdinalIgnoreCase)) {
            return $i
        }
    }

    return -1
}

function Get-ExtInfAttribute {
    param(
        [string]$ExtInf,
        [string]$Name
    )

    $pattern = '(?i)(?:^|\s)' + [regex]::Escape($Name) + '="([^"]*)"'
    $match = [regex]::Match($ExtInf, $pattern)
    if ($match.Success) {
        return $match.Groups[1].Value.Trim()
    }

    return ""
}

function Get-ChannelTitle {
    param([string]$ExtInf)

    $lastComma = $ExtInf.LastIndexOf(",")
    if ($lastComma -ge 0 -and $lastComma -lt ($ExtInf.Length - 1)) {
        return $ExtInf.Substring($lastComma + 1).Trim()
    }

    $tvgName = Get-ExtInfAttribute -ExtInf $ExtInf -Name "tvg-name"
    if ($tvgName) {
        return $tvgName
    }

    return "Tanpa Nama"
}

function Set-GroupTitle {
    param(
        [string]$ExtInf,
        [string]$Category
    )

    if ($ExtInf -match '(?i)(?:^|\s)group-title="[^"]*"') {
        return [regex]::Replace(
            $ExtInf,
            '(?i)(?:^|\s)group-title="[^"]*"',
            ' group-title="' + $Category + '"',
            1
        ).Trim()
    }

    $lastComma = $ExtInf.LastIndexOf(",")
    if ($lastComma -ge 0) {
        return $ExtInf.Substring(0, $lastComma).TrimEnd() + ' group-title="' + $Category + '"' + $ExtInf.Substring($lastComma)
    }

    return $ExtInf
}

function Get-NormalizedCategory {
    param(
        [string]$GroupTitle,
        [string]$ChannelTitle
    )

    if ($null -eq $GroupTitle) {
        $GroupTitle = ""
    }
    if ($null -eq $ChannelTitle) {
        $ChannelTitle = ""
    }

    $group = $GroupTitle.ToLowerInvariant()
    $title = $ChannelTitle.ToLowerInvariant()

    $footballPattern = "football|soccer|world cup|fifa|premier|champions|uefa|laliga|serie a|bundesliga|liga 1|liga 2|coppa|supercup|facup|efl|mutv|lfc|madrid|barca|juventus|inter|milan|arsenal|chelsea|liverpool|manchester|spurs|psg"
    $sportPattern = "sport|sports|espn|eurosport|golf|tennis|nba|motogp|formula|f1|racing|boxing|fight|wrestling|badminton|volley|basket|arena|ssc"

    if ($title -match "telegram|trakteer|donasi|tip|guide|warning") {
        return "Info"
    }

    if ($group -match "^indonesia") {
        return "TV Nasional"
    }

    if ($group -match "world cup|fifa\+|hub premier|bein sports|sky sports family") {
        return "Football"
    }

    if ($group -match "relig|islam|muslim|dakwah|quran") {
        return "Religi"
    }

    if ($group -match "movie") {
        return "Movie"
    }

    if ($group -match "kid|animation|cartoon") {
        return "Kids"
    }

    if ($group -match "news") {
        return "News"
    }

    if ($group -match "music") {
        return "Music"
    }

    if ($group -match "knowledge|documentary|history|science") {
        return "Knowledge"
    }

    if ($group -match "entertain") {
        return "Entertainment"
    }

    if ($title -match $footballPattern) {
        return "Football"
    }

    if ($group -match "fox sports|espn family|sports" -or $title -match $sportPattern) {
        return "Sport"
    }

    if ($group -match "info") {
        return "Info"
    }

    return "Lainnya"
}

function Get-CategoryOrder {
    param([string]$Category)

    switch ($Category) {
        "TV Nasional" { return 1 }
        "Football" { return 2 }
        "Sport" { return 3 }
        "Movie" { return 4 }
        "Entertainment" { return 5 }
        "Kids" { return 6 }
        "News" { return 7 }
        "Music" { return 8 }
        "Knowledge" { return 9 }
        "Religi" { return 10 }
        "Info" { return 11 }
        default { return 99 }
    }
}

function Normalize-BlockCategory {
    param([string]$Block)

    $lines = @($Block -split "\r?\n")
    $extInfIndex = Get-ExtInfIndex -Lines $lines
    if ($extInfIndex -lt 0) {
        return [pscustomobject]@{
            Category  = "Lainnya"
            SortOrder = 99
            SortTitle = "zzzz"
            Text      = $Block
        }
    }

    $extInf = $lines[$extInfIndex].Trim()
    $groupTitle = Get-ExtInfAttribute -ExtInf $extInf -Name "group-title"
    $channelTitle = Get-ChannelTitle -ExtInf $extInf
    $category = Get-NormalizedCategory -GroupTitle $groupTitle -ChannelTitle $channelTitle
    $lines[$extInfIndex] = Set-GroupTitle -ExtInf $extInf -Category $category

    return [pscustomobject]@{
        Category  = $category
        SortOrder = Get-CategoryOrder -Category $category
        SortTitle = $channelTitle.ToLowerInvariant()
        Text      = [string]::Join("`r`n", $lines)
    }
}

$primaryText = Get-PlaylistText -Source $PrimarySource
$secondaryText = Get-PlaylistText -Source $SecondarySource

$primaryHeader = Get-PlaylistHeader -Text $primaryText
$secondaryHeader = Get-PlaylistHeader -Text $secondaryText

$epgUrls = Get-UniqueCsvValues -Values @(
    (Get-HeaderAttribute -Header $primaryHeader -Names @("url-tvg", "tvg-url", "x-tvg-url")),
    (Get-HeaderAttribute -Header $secondaryHeader -Names @("url-tvg", "tvg-url", "x-tvg-url"))
)

$vodLibraries = Get-UniqueCsvValues -Values @(
    (Get-HeaderAttribute -Header $primaryHeader -Names @("vod_library")),
    (Get-HeaderAttribute -Header $secondaryHeader -Names @("vod_library"))
)

$refresh = Get-HeaderAttribute -Header $primaryHeader -Names @("refresh")
if (-not $refresh) {
    $refresh = Get-HeaderAttribute -Header $secondaryHeader -Names @("refresh")
}
if (-not $refresh) {
    $refresh = "24"
}

$headerParts = @("#EXTM3U")
if ($epgUrls.Count -gt 0) {
    $headerParts += 'url-tvg="' + ($epgUrls -join ", ") + '"'
}
if ($vodLibraries.Count -gt 0) {
    $headerParts += 'vod_library="' + ($vodLibraries -join ", ") + '"'
}
$headerParts += 'refresh="' + $refresh + '"'
$headerParts += 'billed-msg="Gabungan IPTV Indonesia dan World Cup"'
$mergedHeader = $headerParts -join " "

$primaryBlocks = Get-PlaylistBlocks -Text $primaryText
$secondaryBlocks = Get-PlaylistBlocks -Text $secondaryText
$mergedBlocks = Merge-Blocks -First $primaryBlocks -Second $secondaryBlocks
$normalizedBlocks = foreach ($block in $mergedBlocks) {
    Normalize-BlockCategory -Block $block
}
$orderedBlocks = $normalizedBlocks | Sort-Object SortOrder, Category, SortTitle, Text

$outputLines = New-Object 'System.Collections.Generic.List[string]'
[void]$outputLines.Add($mergedHeader)
[void]$outputLines.Add("")

foreach ($block in $orderedBlocks) {
    foreach ($line in ($block.Text -split "\r?\n")) {
        [void]$outputLines.Add($line)
    }
    [void]$outputLines.Add("")
}

$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
[System.IO.File]::WriteAllText($Destination, [string]::Join("`r`n", $outputLines), $utf8NoBom)

Write-Host "Playlist gabungan berhasil dibuat:"
Write-Host $Destination
Write-Host ("Jumlah channel gabungan: " + $orderedBlocks.Count)
Write-Host ""
Write-Host "Ringkasan kategori:"
($orderedBlocks | Group-Object Category | Sort-Object Name | ForEach-Object {
    "{0}: {1}" -f $_.Name, $_.Count
}) | ForEach-Object { Write-Host $_ }
