param([string]$src, [string]$dst)
# docx 打包（SKILL.md §1.7）：逐文件加入、条目名一律正斜杠；不要用 ZipFile.CreateFromDirectory（会写反斜杠条目名）
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
if (Test-Path $dst) { Remove-Item $dst -Force }
New-Item -ItemType Directory -Force -Path (Split-Path -Parent $dst) | Out-Null
$zip = [System.IO.Compression.ZipFile]::Open($dst, 'Create')
try {
  Get-ChildItem -Path $src -Recurse -File | ForEach-Object {
    $rel = $_.FullName.Substring($src.Length + 1).Replace('\', '/')
    [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $_.FullName, $rel) | Out-Null
  }
} finally { $zip.Dispose() }
Write-Output 'ZIP OK'
