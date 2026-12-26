param(
    [string]$Date = (Get-Date).ToString("yyyy-MM-dd"),
    [switch]$SkipGit,
    [switch]$SkipBark,
    [switch]$TestPush
)

$ErrorActionPreference = "Stop"

$repoDir = Split-Path -Parent $PSScriptRoot
$configPath = "C:\Users\28778\Documents\Antigravity\daily-ai-edu-briefing\mobile_publish_config.json"

function Read-JsonUtf8([string]$Path) {
    $raw = [System.IO.File]::ReadAllText($Path, [System.Text.Encoding]::UTF8)
    return $raw | ConvertFrom-Json
}

function Normalize-BarkEndpoint([string]$RawUrl) {
    $u = $RawUrl.Trim().TrimEnd("/")
    if (-not $u) { return "" }
    $uri = [System.Uri]$u
    $segments = $uri.AbsolutePath.Trim("/").Split("/") | Where-Object { $_ -ne "" }
    if ($segments.Count -ge 1) {
        return "$($uri.Scheme)://$($uri.Authority)/$($segments[0])"
    }
    return $u
}

# 1. Rebuild data/index.json from data/briefings/*.md
Write-Output "[1/3] Rebuilding data/index.json ..."
& node (Join-Path $repoDir "scripts\build_index.mjs")
if ($LASTEXITCODE -ne 0) {
    throw "build_index.mjs failed with exit code $LASTEXITCODE"
}

$indexPath = Join-Path $repoDir "data\index.json"
$indexData = Read-JsonUtf8 $indexPath
$issue = $indexData.issues | Where-Object { $_.date -eq $Date } | Select-Object -First 1
if (-not $issue) {
    $issue = $indexData.issues | Select-Object -First 1
}
if (-not $issue) {
    throw "No briefing issues found in data/index.json"
}

$config = $null
if ((-not $SkipGit -or -not $SkipBark) -and (Test-Path $configPath)) {
    $config = Read-JsonUtf8 $configPath
}

$branch = if ($config -and $config.git_branch) { $config.git_branch } else { "main" }
$pushedToGit = $false

function Invoke-Git([string[]]$GitArgs) {
    $prevEap = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try {
        $output = & git -C $repoDir @GitArgs 2>&1 | ForEach-Object { $_.ToString() }
        $exitCode = $LASTEXITCODE
    } finally {
        $ErrorActionPreference = $prevEap
    }
    return [PSCustomObject]@{
        ExitCode = $exitCode
        Output   = $output
    }
}

# 2. Commit and push to GitHub (triggers Vercel auto-deploy)
if (-not $SkipGit) {
    Write-Output "[2/3] Checking Git remote and pushing ..."
    $remoteRes = Invoke-Git @("remote")
    $remotes = $remoteRes.Output
    if ($remoteRes.ExitCode -eq 0 -and $remotes -and ($remotes -contains "origin")) {
        $addRes = Invoke-Git @("-c", "core.autocrlf=false", "add", "data/")
        if ($addRes.ExitCode -ne 0) {
            throw "git add failed: $($addRes.Output -join '; ')"
        }
        $statusRes = Invoke-Git @("status", "--porcelain", "data/")
        if ($statusRes.ExitCode -ne 0) {
            throw "git status failed: $($statusRes.Output -join '; ')"
        }
        if ($statusRes.Output) {
            $commitRes = Invoke-Git @("commit", "-m", "chore(briefing): publish $($issue.date)")
            if ($commitRes.ExitCode -ne 0) {
                throw "git commit failed: $($commitRes.Output -join '; ')"
            }
        }
        $pushRes = Invoke-Git @("-c", "http.sslBackend=openssl", "push", "origin", $branch)
        if ($pushRes.ExitCode -ne 0) {
            throw "git push failed: $($pushRes.Output -join '; ')"
        }
        $pushedToGit = $true
        Write-Output "Git push succeeded ($branch)."
    } else {
        Write-Output "Git remote 'origin' not configured yet; skipped git push."
    }
}

# 3. Send Bark push notification to iPhone
if (-not $SkipBark) {
    Write-Output "[3/3] Checking Bark notification config ..."
    $barkUrl = if ($config -and $config.bark_url) { Normalize-BarkEndpoint $config.bark_url } else { "" }
    $siteUrl = if ($config -and $config.site_url) { $config.site_url.Trim().TrimEnd("/") } else { "" }
    $waitSec = if ($config -and $null -ne $config.wait_seconds_before_push) { [int]$config.wait_seconds_before_push } else { 12 }
    $groupName = if ($config -and $config.bark_group) { $config.bark_group } else { "AI-Briefing" }

    if (-not $barkUrl) {
        Write-Output "bark_url is empty in $configPath; skipped Bark notification."
        exit 0
    }

    if ($pushedToGit -and -not $TestPush -and $waitSec -gt 0) {
        Write-Output "Waiting $waitSec seconds for Vercel static deployment ..."
        Start-Sleep -Seconds $waitSec
    }

    $titlePrefix = if ($TestPush) { "[Test] " } else { "" }
    $cnLabel = ([string][char]0x6BCF) + ([string][char]0x65E5) + ([string][char]0x62FE) + ([string][char]0x5149) + ([string][char]0x7B80) + ([string][char]0x62A5)
    $payload = @{
        title = "$titlePrefix$cnLabel | $($issue.date)"
        body  = if ($issue.headline) { $issue.headline } else { $issue.title }
        group = $groupName
    }

    if ($siteUrl) {
        $payload.url = "$siteUrl/?date=$($issue.date)"
        $payload.icon = "$siteUrl/icons/icon-192.png"
    }

    $jsonBody = $payload | ConvertTo-Json -Depth 4 -Compress
    $bodyBytes = [System.Text.Encoding]::UTF8.GetBytes($jsonBody)

    $resp = Invoke-RestMethod -Uri $barkUrl -Method Post -ContentType "application/json; charset=utf-8" -Body $bodyBytes -TimeoutSec 20
    Write-Output "Bark response: $($resp | ConvertTo-Json -Compress)"
}

exit 0
