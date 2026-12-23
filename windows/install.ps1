# 在桌面和开始菜单放一个「Game Gallery」。文件夹搬家后再运行一次。
# Adds Game Gallery to the desktop and Start menu. Run it again if you move this folder.
param([switch]$NoOpen)
$ErrorActionPreference = 'Stop'
$zh = (Get-UICulture).Name -like 'zh*'
function Say($a, $b) { if ($zh) { Write-Host $a } else { Write-Host $b } }
$root = Split-Path $PSScriptRoot
. "$PSScriptRoot\find-python.ps1"

$python = Find-Python
if (-not $python) {
    Say '需要 Python 3，这台电脑上还没有。' 'Python 3 is required and was not found.'
    if (Get-Command winget -ErrorAction SilentlyContinue) {
        $q = if ($zh) { '现在从 python.org 的官方安装包安装吗？(Y/N)' } else { 'Install the official Python now? (Y/N)' }
        if ((Read-Host $q) -match '^[Yy]') {
            winget install --exact --id Python.Python.3.13 --scope user
            $python = Find-Python
        }
    }
    if (-not $python) {
        Say '请从 https://www.python.org/downloads/ 安装 Python，再运行一次。' 'Install Python from https://www.python.org/downloads/, then run this again.'
        exit 1
    }
}
$run = Join-Path (Split-Path $python) 'pythonw.exe'
if (-not (Test-Path $run)) { $run = $python }

$shell = New-Object -ComObject WScript.Shell
$links = foreach ($dir in [Environment]::GetFolderPath('Programs'), [Environment]::GetFolderPath('Desktop')) {
    $link = Join-Path $dir 'Game Gallery.lnk'
    $s = $shell.CreateShortcut($link)
    $s.TargetPath = $run
    $s.Arguments = '"' + (Join-Path $PSScriptRoot 'launch.pyw') + '"'
    $s.WorkingDirectory = $root
    $s.IconLocation = (Join-Path $PSScriptRoot 'AppIcon.ico') + ',0'
    $s.Description = 'Game Gallery'
    $s.Save()
    $link
}
Say '完成。以后从桌面或开始菜单打开 Game Gallery。' 'Done. Open Game Gallery from the desktop or the Start menu.'
if (-not $NoOpen) { Start-Process $links[0] }
