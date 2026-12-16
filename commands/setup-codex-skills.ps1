param(
    [string]$CodexHome,
    [switch]$LinkAgents
)

[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$ErrorActionPreference = 'Stop'
$ZcodeHome = Split-Path -Parent $PSScriptRoot

if (-not $CodexHome) {
    $CodexHome = $env:CODEX_HOME
}
if (-not $CodexHome) {
    $CodexCommand = Get-Command codex.ps1 -ErrorAction SilentlyContinue
    if ($CodexCommand -and (Test-Path -LiteralPath $CodexCommand.Source)) {
        $WrapperText = Get-Content -LiteralPath $CodexCommand.Source -Raw
        if ($WrapperText -match "Join-Path.*PSScriptRoot.*home") {
            $CodexHome = Join-Path (Split-Path -Parent $CodexCommand.Source) 'home'
        }
    }
}
if (-not $CodexHome) {
    $CodexHome = Join-Path $HOME '.codex'
}

$CodexHome = [IO.Path]::GetFullPath($CodexHome)
$CodexSkills = Join-Path $CodexHome 'skills'
if (-not (Test-Path -LiteralPath $CodexSkills -PathType Container)) {
    throw "Codex skills directory not found: $CodexSkills"
}

$AgentSource = [IO.Path]::GetFullPath((Join-Path $ZcodeHome 'AGENTS.md'))
$AgentDestination = Join-Path $CodexHome 'AGENTS.md'
if (-not (Test-Path -LiteralPath $AgentSource -PathType Leaf)) {
    throw "Shared AGENTS.md not found: $AgentSource"
}
$SourceHash = (Get-FileHash -LiteralPath $AgentSource -Algorithm SHA256).Hash
if ($AgentDestination -eq $AgentSource) { throw 'Separate Codex and ZCode homes are required.' }
$AgentItem = Get-ChildItem -LiteralPath $CodexHome -Force -Filter AGENTS.md
if ($AgentItem -and ($AgentItem.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
    if ($AgentItem.LinkType -ne 'SymbolicLink' -or [string]$AgentItem.Target -ne $AgentSource) {
        throw "Unexpected link at $AgentDestination. No changes made."
    }
    Write-Host "AGENTS.md linked to $AgentSource"
} elseif ($AgentItem -and ($AgentItem.PSIsContainer -or $AgentItem.LinkType -eq 'HardLink')) {
    throw "Unexpected directory or hard link at $AgentDestination"
} elseif ($LinkAgents) {
    $Stage = Join-Path $CodexHome ([guid]::NewGuid().ToString() + '.link')
    New-Item -ItemType SymbolicLink -Path $Stage -Target $AgentSource | Out-Null
    try {
        if ((Get-FileHash -LiteralPath $Stage).Hash -ne $SourceHash) { throw 'Link verification failed' }
        if ($AgentItem) {
            $Backup = $Stage + '.bak'
            [IO.File]::Move($AgentDestination, $Backup)
            Write-Host "Previous file saved at $Backup"
        }
        try { [IO.File]::Move($Stage, $AgentDestination) }
        catch {
            if ($AgentItem -and -not (Test-Path -LiteralPath $AgentDestination)) {
                [IO.File]::Move($Backup, $AgentDestination)
            }
            throw
        }
    } finally {
        if (Test-Path -LiteralPath $Stage) { [IO.File]::Delete($Stage) }
    }
    Write-Host "Created AGENTS.md symlink"
} elseif (-not $AgentItem) {
    [IO.File]::Copy($AgentSource, $AgentDestination, $false)
    Write-Host 'Created AGENTS.md copy. Use -LinkAgents for live sharing.'
} elseif ((Get-FileHash -LiteralPath $AgentDestination).Hash -ne $SourceHash) {
    throw "Local AGENTS.md differs. Review changes before using -LinkAgents. No files overwritten."
} else {
    Write-Host 'AGENTS.md copy matches. Use -LinkAgents for live sharing.'
}
if ((Get-FileHash -LiteralPath $AgentDestination).Hash -ne $SourceHash) { throw 'AGENTS.md mismatch' }

$SkillFolders = Get-ChildItem -LiteralPath (Join-Path $ZcodeHome 'skills') -Directory |
    Where-Object { $_.Name -ne '.system' -and (Test-Path -LiteralPath (Join-Path $_.FullName 'SKILL.md')) }

foreach ($Skill in $SkillFolders) {
    $TargetPath = [IO.Path]::GetFullPath($Skill.FullName)
    $LinkPath = Join-Path $CodexSkills $Skill.Name
    if (Test-Path -LiteralPath $LinkPath) {
        $Existing = Get-Item -LiteralPath $LinkPath -Force
        if (($Existing.Attributes -band [IO.FileAttributes]::ReparsePoint) -eq 0) {
            throw "A physical skill folder exists at $LinkPath. Move it aside, then rerun."
        }
        $ExistingTarget = [IO.Path]::GetFullPath([string]$Existing.Target).TrimEnd([char[]]@('\','/'))
        if ([string]::Equals($ExistingTarget, $TargetPath.TrimEnd([char[]]@('\','/')), [StringComparison]::OrdinalIgnoreCase)) {
            Write-Host "Already linked: $($Skill.Name)"
            continue
        }
        throw "Skill already links elsewhere: $LinkPath -> $ExistingTarget"
    }
    New-Item -ItemType Junction -Path $LinkPath -Target $TargetPath | Out-Null
    Write-Host "Linked $($Skill.Name)"
}

# References without SKILL.md are intentionally linked as on-demand guidance.
$SharedGuidance = Join-Path (Join-Path $ZcodeHome 'skills') '_shared-guidance'
if (Test-Path -LiteralPath $SharedGuidance -PathType Container) {
    $GuidanceLink = Join-Path $CodexSkills '_shared-guidance'
    if (-not (Test-Path -LiteralPath $GuidanceLink)) {
        New-Item -ItemType Junction -Path $GuidanceLink -Target ([IO.Path]::GetFullPath($SharedGuidance)) | Out-Null
        Write-Host "Linked _shared-guidance"
    } else {
        $Existing = Get-Item -LiteralPath $GuidanceLink -Force
        $ExistingTarget = [IO.Path]::GetFullPath([string]$Existing.Target).TrimEnd([char[]]@('\','/'))
        $ExpectedTarget = [IO.Path]::GetFullPath($SharedGuidance).TrimEnd([char[]]@('\','/'))
        if (-not [String]::Equals($ExistingTarget, $ExpectedTarget, [StringComparison]::OrdinalIgnoreCase)) {
            throw "_shared-guidance already links elsewhere: $GuidanceLink -> $ExistingTarget"
        }
        Write-Host "Already linked: _shared-guidance"
    }
}

Write-Host "Codex skills now use the Zcode Git working tree"
